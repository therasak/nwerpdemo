// Production flow of a route card: each production operation (operationType 0)
// is complete once its total OK qty reaches the previous operation's total OK
// qty (the shop order qty for the first one), and the flow is complete when
// every operation is.
//
// Same rule the production page computes as ProductionStatus (EditRouteCard.tsx
// handleSave), so existing statuses do not change. It runs on the server so
// that saves from the testing page, and backfills, apply it too.
const PRODUCTION_FLOW = Object.freeze({
    PENDING: 'pending',
    COMPLETED: 'completed'
});

const evaluateProductionFlow = (rows = [], shopOrderQty) => {
    const productionRows = rows.filter(row => (row.operationType ?? 0) === 0);
    const operationCount = new Set(
        productionRows
            .filter(row => row.operation_no !== undefined)
            .map(row => row.operation_no)
    ).size;

    const sorted = [...productionRows].sort((a, b) => (a.operation_no ?? 0) - (b.operation_no ?? 0));
    const incompleteOperations = [];
    let targetQty = Number(shopOrderQty) || 0;
    let completedCount = 0;
    let i = 0;

    while (i < sorted.length) {
        const operationNo = sorted[i].operation_no;
        const processName = sorted[i].processName;
        let totalOkQty = 0;

        while (i < sorted.length && sorted[i].operation_no === operationNo) {
            totalOkQty += Number(sorted[i].totalOkQty) || 0;
            i++;
        }

        if (targetQty > 0 && totalOkQty >= targetQty) completedCount++;
        else incompleteOperations.push({operationNo, processName, totalOkQty, targetQty});

        targetQty = totalOkQty;
    }

    return {
        status: completedCount === operationCount ? PRODUCTION_FLOW.COMPLETED : PRODUCTION_FLOW.PENDING,
        incompleteOperations
    };
};

module.exports = {PRODUCTION_FLOW, evaluateProductionFlow};
