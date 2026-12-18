// BOM workflow: not_created -> created -> reviewed -> approved.
// Re-Revision sends a reviewed/approved BOM to `revision` until it is edited again.
const BOM_STATUS = Object.freeze({
    NOT_CREATED: 'not_created',
    CREATED: 'created',
    REVIEWED: 'reviewed',
    APPROVED: 'approved',
    REVISION: 'revision'
});

const BOM_STATUSES = Object.values(BOM_STATUS);

// Product still carries the booleans that predate bomStatus (the sale-order
// product search filters on bomApproved). Always derive them from the status
// so the two can never drift apart.
const legacyBomFlags = (status) => ({
    bomCreated: [BOM_STATUS.CREATED, BOM_STATUS.REVIEWED, BOM_STATUS.APPROVED].includes(status),
    bomReviewd: [BOM_STATUS.REVIEWED, BOM_STATUS.APPROVED].includes(status),
    bomApproved: status === BOM_STATUS.APPROVED
});

module.exports = {BOM_STATUS, BOM_STATUSES, legacyBomFlags};
