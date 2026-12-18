// One-off backfill of MRIN.productionFlow from the saved route card rows.
// Run from nodejs-backend/:
//   node scripts/backfillProductionFlow.js                   # dry run: report only, writes nothing
//   node scripts/backfillProductionFlow.js --apply           # mark finished production flows as completed
//   node scripts/backfillProductionFlow.js --rollback <file> # put back the values saved by an --apply
//
// productionFlow was only written by the production page, and only from
// 21 Jul 2026, so MRINs whose production rows were saved before then still say
// pending even after testing completed. Each status is recomputed with the rule
// the route card save now applies (utils/routeCardStatus.js).
// Only pending -> completed is written: a stored completed is never downgraded,
// so no route card that is already locked gets reopened for editing.
// Safe to re-run.

require('dotenv').config();
const fs = require('fs');
const mongoose = require('mongoose');
const MRIN = require('../models/MRIN');
const RouteCard = require('../models/RouteCard');
const {PRODUCTION_FLOW, evaluateProductionFlow} = require('../utils/routeCardStatus');

const APPLY = process.argv.includes('--apply');
const rollbackIndex = process.argv.indexOf('--rollback');
const ROLLBACK_FILE = rollbackIndex === -1 ? null : process.argv[rollbackIndex + 1];

const rollback = async (file) => {
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));

    // A field missing from the saved entry did not exist before the backfill
    const ops = saved.map(({_id, ...previous}) => ({
        updateOne: {
            filter: {_id: new mongoose.Types.ObjectId(String(_id))},
            update: 'productionFlow' in previous
                ? {$set: {productionFlow: previous.productionFlow}}
                : {$unset: {productionFlow: ''}}
        }
    }));

    // Raw driver so the model neither re-applies the productionFlow default nor touches updatedAt
    const result = ops.length ? await MRIN.collection.bulkWrite(ops, {ordered: false}) : {modifiedCount: 0};
    console.log(`Rolled back ${result.modifiedCount} of ${saved.length} MRIN(s) from ${file}.`);
};

const describeShortfall = ({operationNo, processName, totalOkQty, targetQty}) =>
    `op ${operationNo} ${processName || ''}: OK ${totalOkQty} of ${targetQty}`;

const run = async () => {
    await mongoose.connect(process.env.MONGO_URI);
    console.log(`Database: ${mongoose.connection.name} @ ${mongoose.connection.host}`);

    if (rollbackIndex !== -1) {
        if (!ROLLBACK_FILE) throw new Error('Usage: --rollback <production-flow-backup-file.json>');
        await rollback(ROLLBACK_FILE);
        await mongoose.disconnect();
        return;
    }

    console.log(`Mode: ${APPLY ? 'APPLY' : 'DRY RUN (pass --apply to write)'}\n`);

    // lean() skips schema defaults, so a productionFlow that was never written shows as missing
    const [mrins, routeCards] = await Promise.all([
        MRIN.find({}, 'mrinNumber shopOrderQty productionFlow testingFlow').lean(),
        RouteCard.find({}, 'mrin routeCardData.rows updatedAt').lean()
    ]);

    // createRouteCard keeps one route card per MRIN; if there are duplicates use the latest one
    const routeCardByMrin = new Map();
    const duplicateMrins = new Set();
    for (const routeCard of routeCards) {
        const key = String(routeCard.mrin);
        const existing = routeCardByMrin.get(key);
        if (existing) duplicateMrins.add(key);
        if (!existing || routeCard.updatedAt > existing.updatedAt) routeCardByMrin.set(key, routeCard);
    }

    const mrinIds = new Set(mrins.map(m => String(m._id)));
    const orphanRouteCards = routeCards.filter(rc => !mrinIds.has(String(rc.mrin)));

    const toComplete = [];
    const keptCompleted = [];
    const testingDoneProductionShort = [];
    let withRouteCard = 0;

    for (const mrin of mrins) {
        const routeCard = routeCardByMrin.get(String(mrin._id));
        if (!routeCard) continue;
        withRouteCard++;

        const {status, incompleteOperations} = evaluateProductionFlow(routeCard.routeCardData?.rows || [], mrin.shopOrderQty);
        const stored = mrin.productionFlow;

        if (status === PRODUCTION_FLOW.COMPLETED) {
            if (stored !== PRODUCTION_FLOW.COMPLETED) toComplete.push(mrin);
        } else if (stored === PRODUCTION_FLOW.COMPLETED) {
            keptCompleted.push({mrin, incompleteOperations});
        } else if (mrin.testingFlow === 'completed') {
            testingDoneProductionShort.push({mrin, incompleteOperations});
        }
    }

    console.log(`MRINs with a route card: ${withRouteCard} of ${mrins.length}`);

    console.log(`\nWill be marked production COMPLETED (rows are complete, stored as pending or missing): ${toComplete.length}`);
    toComplete.forEach(m => console.log(`  + ${m.mrinNumber} (stored: ${m.productionFlow ?? 'missing'}, testing: ${m.testingFlow ?? 'missing'})`));
    if (toComplete.length) console.log('  Note: the Edit action on Route Card Production flow is hidden once production is completed.');

    console.log(`\nLEFT AS IS - stored completed but the rows say pending (not downgraded): ${keptCompleted.length}`);
    keptCompleted.forEach(({mrin, incompleteOperations}) =>
        console.log(`  = ${mrin.mrinNumber}: ${incompleteOperations.map(describeShortfall).join('; ')}`));

    console.log(`\nNEEDS REVIEW - testing completed but the production rows are short (stays pending): ${testingDoneProductionShort.length}`);
    testingDoneProductionShort.forEach(({mrin, incompleteOperations}) =>
        console.log(`  ! ${mrin.mrinNumber}: ${incompleteOperations.map(describeShortfall).join('; ')}`));

    if (duplicateMrins.size) {
        console.log(`\nWARNING: ${duplicateMrins.size} MRIN(s) have more than one route card; the latest one was used:`);
        mrins.filter(m => duplicateMrins.has(String(m._id))).forEach(m => console.log(`  ! ${m.mrinNumber}`));
    }
    if (orphanRouteCards.length) {
        console.log(`\nWARNING: ${orphanRouteCards.length} route card(s) point at an MRIN that no longer exists (ignored):`);
        orphanRouteCards.forEach(rc => console.log(`  ! RouteCard ${rc._id} -> MRIN ${rc.mrin}`));
    }

    if (APPLY && toComplete.length) {
        const previousValues = toComplete.map(m => ('productionFlow' in m
            ? {_id: m._id, productionFlow: m.productionFlow}
            : {_id: m._id}));

        // Written before any update, so a failure here aborts the backfill
        const backupFile = `production-flow-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
        fs.writeFileSync(backupFile, JSON.stringify(previousValues, null, 2));
        console.log(`\nSaved previous values of ${previousValues.length} MRIN(s) to ${backupFile}`);

        const ops = toComplete.map(m => ({
            updateOne: {
                filter: {_id: m._id},
                update: {$set: {productionFlow: PRODUCTION_FLOW.COMPLETED}},
                timestamps: false
            }
        }));
        const result = await MRIN.bulkWrite(ops, {ordered: false});
        console.log(`Updated ${result.modifiedCount} MRIN(s). Undo with: node scripts/backfillProductionFlow.js --rollback ${backupFile}`);
    } else if (!APPLY) {
        console.log('\nDry run only - nothing was written.');
    }

    await mongoose.disconnect();
};

run().catch(async (error) => {
    console.error('Backfill failed:', error);
    await mongoose.disconnect();
    process.exit(1);
});
