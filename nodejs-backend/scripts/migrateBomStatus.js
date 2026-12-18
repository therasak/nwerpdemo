// One-off backfill of Product.bomStatus from the existing BOM data.
// Run from nodejs-backend/:
//   node scripts/migrateBomStatus.js                   # dry run: report only, writes nothing
//   node scripts/migrateBomStatus.js --apply           # write bomStatus + normalised legacy flags
//   node scripts/migrateBomStatus.js --rollback <file> # put back the values saved by an --apply
//
// --apply first saves the previous bomStatus/bomCreated/bomReviewd/bomApproved of
// every product it changes to bom-status-backup-<time>.json. Undo with --rollback
// rather than restoring the products collection, which would also roll back stock.
//
// Live records were written by three generations of the BOM code, so each
// status is inferred from every place that could have recorded it:
//   - Apr-Jul 2026: approve set only BOM.isApproved; review set no flag at all.
//   - From 21/22 Jul 2026: Product.bomCreated/bomReviewd/bomApproved and BOM.status 1/2.
//   - Re-Revision pushes a history entry with createdDate: null until the BOM is edited.
// Safe to re-run: the new controllers keep all of those signals consistent.

require('dotenv').config();
const fs = require('fs');
const mongoose = require('mongoose');
const BOM = require('../models/BOM');
const Product = require('../models/Product');
const {BOM_STATUS, BOM_STATUSES, legacyBomFlags} = require('../utils/bomStatus');

const APPLY = process.argv.includes('--apply');
const rollbackIndex = process.argv.indexOf('--rollback');
const ROLLBACK_FILE = rollbackIndex === -1 ? null : process.argv[rollbackIndex + 1];
const SAVED_FIELDS = ['bomStatus', 'bomCreated', 'bomReviewd', 'bomApproved'];

const rollback = async (file) => {
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));

    // A field missing from the saved entry did not exist before the migration
    const ops = saved.map(({_id, ...previous}) => {
        const update = {};
        for (const field of SAVED_FIELDS) {
            if (field in previous) (update.$set ??= {})[field] = previous[field];
            else (update.$unset ??= {})[field] = '';
        }
        return {updateOne: {filter: {_id: new mongoose.Types.ObjectId(String(_id))}, update}};
    });

    // Raw driver so the model neither re-applies the bomStatus default nor touches updatedAt
    const result = ops.length ? await Product.collection.bulkWrite(ops, {ordered: false}) : {modifiedCount: 0};
    console.log(`Rolled back ${result.modifiedCount} of ${saved.length} product(s) from ${file}.`);
};

const classify = (bom, product) => {
    if (!bom) return BOM_STATUS.NOT_CREATED;
    if (product.bomApproved === true || bom.isApproved === true || bom.status === 2) return BOM_STATUS.APPROVED;
    if (product.bomReviewd === true || bom.isReviewed === true || bom.status === 1) return BOM_STATUS.REVIEWED;

    const latest = bom.updatedDates?.[bom.updatedDates.length - 1];
    if (latest && latest.createdDate === null) return BOM_STATUS.REVISION;

    return BOM_STATUS.CREATED;
};

const label = (product) => `${product.code} | ${product.name}`;

const run = async () => {
    await mongoose.connect(process.env.MONGO_URI);
    console.log(`Database: ${mongoose.connection.name} @ ${mongoose.connection.host}`);

    if (rollbackIndex !== -1) {
        if (!ROLLBACK_FILE) throw new Error('Usage: --rollback <bom-status-backup-file.json>');
        await rollback(ROLLBACK_FILE);
        await mongoose.disconnect();
        return;
    }

    console.log(`Mode: ${APPLY ? 'APPLY' : 'DRY RUN (pass --apply to write)'}\n`);

    const [products, boms] = await Promise.all([
        Product.find({}, 'name code bomStatus bomCreated bomReviewd bomApproved').lean(),
        BOM.find({}, 'final_good status isApproved isReviewed updatedDates updatedAt').lean()
    ]);

    // Normally one BOM per final good; if there are duplicates use the latest one
    const bomByProduct = new Map();
    const duplicateBomProducts = new Set();
    for (const bom of boms) {
        const key = String(bom.final_good);
        const existing = bomByProduct.get(key);
        if (existing) duplicateBomProducts.add(key);
        if (!existing || bom.updatedAt > existing.updatedAt) bomByProduct.set(key, bom);
    }

    const productIds = new Set(products.map(p => String(p._id)));
    const orphanBoms = boms.filter(bom => !productIds.has(String(bom.final_good)));

    const counts = Object.fromEntries(BOM_STATUSES.map(status => [status, 0]));
    const gainsApproval = [];
    const losesApproval = [];
    const ops = [];
    const previousValues = [];

    for (const product of products) {
        const status = classify(bomByProduct.get(String(product._id)), product);
        const flags = legacyBomFlags(status);
        counts[status]++;

        // bomApproved gates the sale-order product search, so list every change to it
        if (flags.bomApproved && product.bomApproved !== true) gainsApproval.push(product);
        if (!flags.bomApproved && product.bomApproved === true) losesApproval.push(product);

        const unchanged = product.bomStatus === status &&
            Object.entries(flags).every(([key, value]) => product[key] === value);
        if (unchanged) continue;

        const previous = {_id: product._id};
        for (const field of SAVED_FIELDS) {
            if (field in product) previous[field] = product[field];
        }
        previousValues.push(previous);

        ops.push({
            updateOne: {
                filter: {_id: product._id},
                update: {$set: {bomStatus: status, ...flags}},
                timestamps: false
            }
        });
    }

    console.log('Resulting BOM status per product:');
    for (const status of BOM_STATUSES) console.log(`  ${status.padEnd(12)} ${counts[status]}`);

    console.log(`\nProducts to update: ${ops.length} of ${products.length}`);

    console.log(`\nWill BECOME available in sale-order product search (approved BOM, bomApproved was not set): ${gainsApproval.length}`);
    gainsApproval.forEach(p => console.log(`  + ${label(p)}`));

    console.log(`\nWill be REMOVED from sale-order product search (bomApproved set but no approved BOM): ${losesApproval.length}`);
    losesApproval.forEach(p => console.log(`  - ${label(p)}`));

    if (duplicateBomProducts.size) {
        console.log(`\nWARNING: ${duplicateBomProducts.size} product(s) have more than one BOM; the latest one was used:`);
        products.filter(p => duplicateBomProducts.has(String(p._id))).forEach(p => console.log(`  ! ${label(p)}`));
    }
    if (orphanBoms.length) {
        console.log(`\nWARNING: ${orphanBoms.length} BOM(s) point at a product that no longer exists (ignored):`);
        orphanBoms.forEach(bom => console.log(`  ! BOM ${bom._id} -> product ${bom.final_good}`));
    }

    if (APPLY && ops.length) {
        // Written before any update, so a failure here aborts the migration
        const backupFile = `bom-status-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
        fs.writeFileSync(backupFile, JSON.stringify(previousValues, null, 2));
        console.log(`\nSaved previous values of ${previousValues.length} product(s) to ${backupFile}`);

        const result = await Product.bulkWrite(ops, {ordered: false});
        console.log(`Updated ${result.modifiedCount} product(s). Undo with: node scripts/migrateBomStatus.js --rollback ${backupFile}`);
    } else if (!APPLY) {
        console.log('\nDry run only - nothing was written.');
    }

    await mongoose.disconnect();
};

run().catch(async (error) => {
    console.error('Migration failed:', error);
    await mongoose.disconnect();
    process.exit(1);
});
