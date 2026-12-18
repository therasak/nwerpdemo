// One-off cleanup of duplicate Inventory records (more than one active record per product).
// Run from nodejs-backend/:
//   node scripts/dedupeInventory.js                   # dry run: report only, writes nothing
//   node scripts/dedupeInventory.js --apply           # delete the stray records, then add the unique index
//   node scripts/dedupeInventory.js --apply --skip-index  # delete only; add the index later (old code still live)
//   node scripts/dedupeInventory.js --rollback <file> # put back the records saved by an --apply
//
// Why the duplicates exist: Inventory used to be looked up by {productId, userId}, so when a
// second user (e.g. finance making a supplier payment) touched a product, a second record was
// upserted for that user. Stock is really per product, and the real figure is the one kept in
// step with the batch-level inventorylogs (IIR approval, MRIN issue, etc.).
//
// For each duplicated product the record to KEEP is the one whose quantity equals the sum of
// inventorylogs.availableQty for that product (the oldest one if several match). The others are
// deleted. A product is left alone and listed for manual review when no record matches the logs
// or when a record that would be deleted holds WIP stock.
//
// --apply saves every deleted record to inventory-dedupe-backup-<time>.json before deleting,
// then creates the unique {productId} index from models/Inventory.js. Safe to re-run.

require('dotenv').config();
const fs = require('fs');
const mongoose = require('mongoose');
const Inventory = require('../models/Inventory');
const InventoryLog = require('../models/InventoryLog');
const Product = require('../models/Product');

const {EJSON} = mongoose.mongo.BSON;

const APPLY = process.argv.includes('--apply');
// The unique index makes the old {productId, userId} upserts fail, so hold it back until the new code is live
const SKIP_INDEX = process.argv.includes('--skip-index');
const rollbackIndex = process.argv.indexOf('--rollback');
const ROLLBACK_FILE = rollbackIndex === -1 ? null : process.argv[rollbackIndex + 1];

const describe = (inv) =>
    `${inv._id} qty=${inv.quantity} wip=${inv.wip || 0} user=${inv.userId} created=${inv.createdAt?.toISOString().slice(0, 10)}`;

const rollback = async (file) => {
    const docs = EJSON.parse(fs.readFileSync(file, 'utf8'), {relaxed: false});

    // The restored records are duplicates by definition, so the unique index has to go first
    const indexes = await Inventory.collection.indexes();
    if (indexes.some(index => index.name === 'productId_1')) {
        await Inventory.collection.dropIndex('productId_1');
        console.log('Dropped unique index productId_1 (the app will log an index error until the duplicates are removed again).');
    }

    const result = docs.length ? await Inventory.collection.insertMany(docs, {ordered: false}) : {insertedCount: 0};
    console.log(`Restored ${result.insertedCount} of ${docs.length} inventory record(s) from ${file}.`);
};

const run = async () => {
    // No automatic index builds or collection creation: this may run against the live DB
    await mongoose.connect(process.env.MONGO_URI, {autoIndex: false, autoCreate: false});
    console.log(`Database: ${mongoose.connection.name} @ ${mongoose.connection.host}`);

    if (rollbackIndex !== -1) {
        if (!ROLLBACK_FILE) throw new Error('Usage: --rollback <inventory-dedupe-backup-file.json>');
        await rollback(ROLLBACK_FILE);
        await mongoose.disconnect();
        return;
    }

    console.log(`Mode: ${APPLY ? 'APPLY' : 'DRY RUN (pass --apply to write)'}\n`);

    const groups = await Inventory.aggregate([
        {$match: {isDeleted: false}},
        {$sort: {createdAt: 1, _id: 1}},
        {$group: {_id: '$productId', count: {$sum: 1}, docs: {$push: '$$ROOT'}}},
        {$match: {count: {$gt: 1}}}
    ]);

    const productIds = groups.map(group => group._id);
    const [products, logTotals] = await Promise.all([
        Product.find({_id: {$in: productIds}}, 'name code').lean(),
        InventoryLog.aggregate([
            {$match: {productId: {$in: productIds}}},
            {$group: {_id: '$productId', availableQty: {$sum: '$availableQty'}}}
        ])
    ]);
    const productById = new Map(products.map(product => [String(product._id), product]));
    const logQtyByProduct = new Map(logTotals.map(total => [String(total._id), total.availableQty]));

    const toDelete = [];
    const manualReview = [];
    let quantityChanges = 0;

    for (const group of groups) {
        const product = productById.get(String(group._id));
        const label = product ? `${product.code} | ${product.name}` : `(missing product) ${group._id}`;
        const logQty = logQtyByProduct.get(String(group._id)) || 0;

        const keep = group.docs.find(doc => doc.quantity === logQty);
        const remove = keep ? group.docs.filter(doc => doc !== keep) : [];
        const reason = !keep
            ? `no record matches inventory logs (availableQty ${logQty})`
            : remove.some(doc => (doc.wip || 0) > 0) ? 'a record to delete holds WIP stock' : null;

        if (reason) {
            manualReview.push({label, reason, docs: group.docs});
            continue;
        }

        const differs = remove.some(doc => doc.quantity !== keep.quantity);
        if (differs) quantityChanges++;
        console.log(`${label}  (logs availableQty ${logQty})${differs ? '  <-- displayed stock differed' : ''}`);
        console.log(`    keep    ${describe(keep)}`);
        remove.forEach(doc => console.log(`    delete  ${describe(doc)}`));
        toDelete.push(...remove);
    }

    console.log(`\nProducts with duplicate inventory records: ${groups.length}`);
    console.log(`Records to delete: ${toDelete.length} (products where the duplicate showed a different stock figure: ${quantityChanges})`);

    if (manualReview.length) {
        console.log(`\nMANUAL REVIEW - left unchanged (${manualReview.length}):`);
        manualReview.forEach(({label, reason, docs}) => {
            console.log(`  ! ${label}: ${reason}`);
            docs.forEach(doc => console.log(`        ${describe(doc)}`));
        });
    }

    if (!APPLY) {
        console.log('\nDry run only - nothing was written.');
        await mongoose.disconnect();
        return;
    }

    if (toDelete.length) {
        // Written before any delete, so a failure here aborts the cleanup
        const backupFile = `inventory-dedupe-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
        fs.writeFileSync(backupFile, EJSON.stringify(toDelete, null, 2, {relaxed: false}));
        console.log(`\nSaved ${toDelete.length} record(s) to ${backupFile}`);

        const result = await Inventory.collection.deleteMany({_id: {$in: toDelete.map(doc => doc._id)}});
        console.log(`Deleted ${result.deletedCount} record(s). Undo with: node scripts/dedupeInventory.js --rollback ${backupFile}`);
    }

    if (SKIP_INDEX) {
        console.log('Unique index NOT created (--skip-index); run --apply again after deploying the new code.');
    } else {
        try {
            await Inventory.createIndexes();
            console.log('Unique index on productId is in place.');
        } catch (error) {
            console.log(`Unique index NOT created (${error.message}). Resolve the manual-review products and re-run --apply.`);
        }
    }

    await mongoose.disconnect();
};

run().catch(async (error) => {
    console.error('Inventory cleanup failed:', error);
    await mongoose.disconnect();
    process.exit(1);
});
