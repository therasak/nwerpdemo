// One-off repair of Inventory.wip and of OPEN (not yet received) MRINs.
// Run from nodejs-backend/:
//   node scripts/repairMrinWip.js                   # dry run: report only, writes nothing
//   node scripts/repairMrinWip.js --apply           # write the corrections
//   node scripts/repairMrinWip.js --rollback <file> # put back the values saved by an --apply
//
// WIP is one running pool per raw material (material left on the production floor). Each MRIN
// row starts from `wip` = the pool and leaves excessQty = max(0, wip + issuedQty - requiredQty),
// which becomes the pool for the next MRIN. Some MRINs were raised from a wrong pool (duplicate
// inventory records showed wip 0; editing/deleting an older MRIN reset it to a stale value), so
// the floor balance was lost from that point on.
//
// For every raw material the MRIN chain is walked oldest -> newest IN MEMORY to get the real
// floor balance. Then only:
//   - open MRIN rows (pendingMRIN !== 'completed') get the corrected wip / excessQty, and
//   - Inventory.wip is set to the real balance.
// Completed (received) MRINs are NEVER modified: their stored figures are only listed in the report
// as "kept as recorded". issuedQty, requiredQty, GRN details, stock quantities, lastMRIN and the
// product stock-history log are not touched.
//
// Products with a completed EIN item or a completed PGRN line are skipped and listed for manual
// review: those also change WIP, outside the MRIN chain.
//
// --apply saves every previous value to mrin-wip-backup-<time>.json first. Safe to re-run.

require('dotenv').config();
const fs = require('fs');
const mongoose = require('mongoose');
const MRIN = require('../models/MRIN');
const Inventory = require('../models/Inventory');
const Product = require('../models/Product');
const EIN = require('../models/EIN');
const PGRN = require('../models/PGRN');

const {EJSON} = mongoose.mongo.BSON;

const APPLY = process.argv.includes('--apply');
const rollbackIndex = process.argv.indexOf('--rollback');
const ROLLBACK_FILE = rollbackIndex === -1 ? null : process.argv[rollbackIndex + 1];

const round4 = (num) => Math.round(num * 10000) / 10000;
const num = (value) => round4(Number(value) || 0);
// Same rule as the MRIN issue screen (MRINIssueEdit.tsx)
const computeExcess = (wip, issuedQty, requiredQty) => Math.max(0, round4(wip + issuedQty - requiredQty));
const isOpen = (mrin) => mrin.pendingMRIN !== 'completed';

// Raw driver writes so the repair does not bump updatedAt (MRIN lists are sorted by it)
const setOrUnset = (fields) => {
    const update = {};
    for (const [key, value] of Object.entries(fields)) {
        if (value === null || value === undefined) (update.$unset ??= {})[key] = '';
        else (update.$set ??= {})[key] = value;
    }
    return update;
};

const writeOps = async (ops, session) => {
    for (const op of ops) {
        if (op.kind === 'mrinRow') {
            await MRIN.collection.updateOne(
                {_id: op.mrinId},
                setOrUnset({'rawMaterials.$[rm].wip': op.wip, 'rawMaterials.$[rm].excessQty': op.excessQty}),
                {arrayFilters: [{'rm._id': op.rowId}], session}
            );
        } else {
            await Inventory.collection.updateOne({_id: op.inventoryId}, setOrUnset({wip: op.wip}), {session});
        }
    }
};

const inTransaction = async (work) => {
    const session = await mongoose.startSession();
    try {
        await session.withTransaction(() => work(session));
    } finally {
        await session.endSession();
    }
};

const rollback = async (file) => {
    const saved = EJSON.parse(fs.readFileSync(file, 'utf8'), {relaxed: false});
    await inTransaction(session => writeOps(saved, session));
    console.log(`Restored ${saved.length} previous value(s) from ${file}.`);
};

const productsWithOtherWipMovements = async () => {
    const [einProducts, pgrnProducts] = await Promise.all([
        EIN.aggregate([
            {$unwind: '$items'},
            {$match: {'items.status': 'completed'}},
            {$group: {_id: '$items.productId'}}
        ]),
        PGRN.aggregate([
            {$match: {status: 'completed'}},
            {$unwind: '$product'},
            {$group: {_id: '$product.productId'}}
        ])
    ]);
    const reasons = new Map();
    einProducts.forEach(({_id}) => reasons.set(String(_id), 'completed EIN item'));
    pgrnProducts.forEach(({_id}) => {
        const key = String(_id);
        reasons.set(key, reasons.has(key) ? `${reasons.get(key)} + completed PGRN` : 'completed PGRN');
    });
    return reasons;
};

const run = async () => {
    // No automatic index builds or collection creation: this may run against the live DB
    await mongoose.connect(process.env.MONGO_URI, {autoIndex: false, autoCreate: false});
    console.log(`Database: ${mongoose.connection.name} @ ${mongoose.connection.host}`);

    if (rollbackIndex !== -1) {
        if (!ROLLBACK_FILE) throw new Error('Usage: --rollback <mrin-wip-backup-file.json>');
        await rollback(ROLLBACK_FILE);
        await mongoose.disconnect();
        return;
    }

    console.log(`Mode: ${APPLY ? 'APPLY' : 'DRY RUN (pass --apply to write)'}\n`);

    const mrins = await MRIN.find({}, 'mrinNumber createdAt pendingMRIN isApproved rawMaterials')
        .sort({createdAt: 1, _id: 1})
        .lean();

    // Raw-material rows per product, oldest MRIN first
    const chains = new Map();
    for (const mrin of mrins) {
        for (const row of mrin.rawMaterials || []) {
            if (!row.productId) continue;
            const key = String(row.productId);
            if (!chains.has(key)) chains.set(key, []);
            chains.get(key).push({mrin, row});
        }
    }

    const productIds = [...chains.keys()].map(id => new mongoose.Types.ObjectId(id));
    const [inventories, products, skipReasons] = await Promise.all([
        Inventory.find({productId: {$in: productIds}, isDeleted: false}, 'productId wip quantity').lean(),
        Product.find({_id: {$in: productIds}}, 'name code').lean(),
        productsWithOtherWipMovements()
    ]);
    const inventoryByProduct = new Map(inventories.map(inv => [String(inv.productId), inv]));
    const productById = new Map(products.map(product => [String(product._id), product]));

    const ops = [];        // new values to write
    const previous = [];   // the values they replace, for --rollback
    const manualReview = [];
    const correctedWip = new Map(); // productId -> rowId -> corrected wip, for the approval check below
    let openRowChanges = 0;
    let keptRows = 0;
    let inventoryChanges = 0;

    for (const [productId, chain] of chains) {
        const product = productById.get(productId);
        const label = product ? `${product.code} | ${product.name}` : `(missing product) ${productId}`;
        const inventory = inventoryByProduct.get(productId);

        if (skipReasons.has(productId)) {
            manualReview.push(`${label}: ${skipReasons.get(productId)}`);
            continue;
        }
        if (!inventory) {
            manualReview.push(`${label}: no active inventory record`);
            continue;
        }

        const lines = [];
        const rowWip = new Map();
        let pool = null;
        chain.forEach(({mrin, row}, index) => {
            const storedWip = num(row.wip);
            const storedExcess = num(row.excessQty);
            const wip = index === 0 ? storedWip : pool;
            const excess = computeExcess(wip, num(row.issuedQty), num(row.requiredQty));
            pool = excess;
            rowWip.set(String(row._id), wip);

            if (wip === storedWip && excess === storedExcess) return;

            if (isOpen(mrin)) {
                openRowChanges++;
                lines.push(`    ${mrin.mrinNumber} (open)       wip ${storedWip} -> ${wip}, excess ${storedExcess} -> ${excess}`);
                ops.push({kind: 'mrinRow', mrinId: mrin._id, rowId: row._id, wip, excessQty: excess});
                previous.push({kind: 'mrinRow', mrinId: mrin._id, rowId: row._id, wip: row.wip ?? null, excessQty: row.excessQty ?? null});
            } else {
                keptRows++;
                lines.push(`    ${mrin.mrinNumber} (completed)  kept as recorded: wip ${storedWip}, excess ${storedExcess} (floor balance was wip ${wip}, excess ${excess})`);
            }
        });
        correctedWip.set(productId, rowWip);

        const storedPool = num(inventory.wip);
        const inventoryChanged = storedPool !== pool;
        if (inventoryChanged) {
            inventoryChanges++;
            ops.push({kind: 'inventory', inventoryId: inventory._id, wip: pool});
            previous.push({kind: 'inventory', inventoryId: inventory._id, wip: inventory.wip ?? null});
        }

        if (lines.length || inventoryChanged) {
            console.log(`${label}`);
            console.log(`    Inventory.wip ${storedPool}${inventoryChanged ? ` -> ${pool}` : ' (unchanged)'}`);
            lines.forEach(line => console.log(line));
        }
    }

    // Report only: open MRINs held for TDO that the corrected WIP would now cover
    const quantityByProduct = new Map(inventories.map(inv => [String(inv.productId), num(inv.quantity)]));
    const nowCovered = mrins.filter(mrin => isOpen(mrin) && !mrin.isApproved && (mrin.rawMaterials || []).every(row => {
        const key = String(row.productId);
        const wip = correctedWip.get(key)?.get(String(row._id)) ?? num(row.wip);
        return (quantityByProduct.get(key) || 0) + wip >= num(row.requiredQty);
    }));

    console.log(`\nOpen MRIN rows to correct: ${openRowChanges}`);
    console.log(`Inventory WIP values to correct: ${inventoryChanges}`);
    console.log(`Completed MRIN rows kept as recorded: ${keptRows}`);

    if (nowCovered.length) {
        console.log(`\nOpen MRINs awaiting TDO approval that the corrected WIP would now cover (not changed - approve manually if right):`);
        nowCovered.forEach(mrin => console.log(`  ? ${mrin.mrinNumber}`));
    }
    if (manualReview.length) {
        console.log(`\nMANUAL REVIEW - left unchanged (${manualReview.length}):`);
        manualReview.forEach(line => console.log(`  ! ${line}`));
    }

    if (!APPLY) {
        console.log('\nDry run only - nothing was written.');
    } else if (ops.length) {
        // Written before any update, so a failure here aborts the repair
        const backupFile = `mrin-wip-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
        fs.writeFileSync(backupFile, EJSON.stringify(previous, null, 2, {relaxed: false}));
        console.log(`\nSaved ${previous.length} previous value(s) to ${backupFile}`);

        await inTransaction(session => writeOps(ops, session));
        console.log(`Wrote ${ops.length} correction(s). Undo with: node scripts/repairMrinWip.js --rollback ${backupFile}`);
    } else {
        console.log('\nNothing to correct.');
    }

    await mongoose.disconnect();
};

run().catch(async (error) => {
    console.error('MRIN WIP repair failed:', error);
    await mongoose.disconnect();
    process.exit(1);
});
