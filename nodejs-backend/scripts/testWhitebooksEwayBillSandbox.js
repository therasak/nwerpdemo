// Smoke test for the Whitebooks E-Way Bill sandbox connection.
// Run from nodejs-backend/: node scripts/testWhitebooksEwayBillSandbox.js
//
// Uses the exact dummy payload shape from the Whitebooks sandbox docs (the
// fromGstin/toGstin here are the specific demo GSTINs this sandbox account
// is provisioned for -- WHITEBOOKS_EWB_SANDBOX_GSTIN in .env must match
// fromGstin exactly, confirmed via "Invalid GSTIN for this user" otherwise)
// to verify credentials + connectivity + response shape independent of real
// invoice data, before exercising the full flow through ewayBillController.js.

require('dotenv').config();
const { generateEwayBill } = require('../utils/whitebooksEwayBillService');

const samplePayload = {
  supplyType: 'O',
  subSupplyType: '1',
  subSupplyDesc: ' ',
  docType: 'INV',
  docNo: `T${Date.now().toString().slice(-9)}`, // NIC caps docNo around 16 chars
  docDate: new Date().toLocaleDateString('en-GB').replace(/\//g, '/'), // dd/mm/yyyy

  fromGstin: '29AAGCB1286Q000',
  fromTrdName: 'welton',
  fromAddr1: '2ND CROSS NO 59  19  A',
  fromAddr2: 'GROUND FLOOR OSBORNE ROAD',
  fromPlace: 'FRAZER TOWN',
  actFromStateCode: 29,
  fromPincode: 560001,
  fromStateCode: 29,

  toGstin: '05AAACH6188F1ZM',
  toTrdName: 'sthuthya',
  toAddr1: 'Shree Nilaya',
  toAddr2: 'Dasarahosahalli',
  toPlace: 'Beml Nagar',
  toPincode: 263652,
  actToStateCode: 5,
  toStateCode: 5,

  transactionType: 1,
  totalValue: 56099,
  cgstValue: 0,
  sgstValue: 0,
  igstValue: 300.67,
  cessValue: 400.56,
  cessNonAdvolValue: 400,
  totInvValue: 57200.23,
  otherValue: 0,

  transMode: '1',
  transDistance: '2487',
  transporterName: '',
  transporterId: '05AAACG0904A1ZL',
  transDocNo: '12',
  transDocDate: '',
  vehicleNo: 'APR3214',
  vehicleType: 'R',

  itemList: [
    {
      productName: 'Wheat',
      productDesc: 'Wheat',
      hsnCode: 33030010,
      quantity: 4,
      qtyUnit: 'BOX',
      taxableAmount: 56099,
      sgstRate: 0,
      cgstRate: 0,
      igstRate: 3,
      cessRate: 0,
      cessNonadvol: 0
    }
  ]
};

(async () => {
  try {
    console.log('Calling Whitebooks sandbox genewaybill...');
    // gstin passed here must match samplePayload.fromGstin -- this script
    // uses the sandbox's own demo identity, independent of CompanySettings.
    const result = await generateEwayBill(samplePayload.fromGstin, samplePayload);
    console.log('SUCCESS. Raw response:');
    console.log(JSON.stringify(result, null, 2));
  } catch (err) {
    console.error('FAILED.');
    console.error('Message:', err.message);
    if (err.data) {
      console.error('Response body:', JSON.stringify(err.data, null, 2));
    }
    process.exitCode = 1;
  }
})();
