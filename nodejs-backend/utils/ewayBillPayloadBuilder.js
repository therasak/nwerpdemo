// Maps our Invoice + Customer + CompanySettings + transport form data into
// the NIC/Whitebooks genewaybill JSON payload shape.
//
// Known simplifications (our data model doesn't carry these distinctions
// today -- revisit if NIC validation rejects a real submission):
//   - subSupplyType is always "1" (Supply).
//   - transactionType is always 1 (Regular) -- we don't track a separate
//     ship-to address, so bill-to/ship-to combinations aren't modeled.
//   - vehicleType is always "R" (Regular), never "O" (Over Dimensional Cargo).
//   - cess is always 0 -- not tracked anywhere in our invoice/tax model.
//   - fromStateCode/toStateCode prefer an explicit stateCode field
//     (CompanySettings.gstStateCode / Customer.*Address.stateCode) when set,
//     falling back to deriving it from the first two digits of the GSTIN
//     itself (which IS the GST state code by spec) when not.
//   - The "to" address is the customer's SHIPPING address (goods physically
//     move there), falling back to billing only if shipping isn't set.
//   - The entire "from" party (fromGstin + trade name + address + pincode)
//     comes from whitebooksEwayBillService.getActiveFromParty() as ONE
//     consistent unit, not just fromGstin alone -- confirmed NIC rejects a
//     GSTIN/pincode combo that doesn't belong to the same state ("Invalid
//     Supplier ship from State Code for the given pincode") even when the
//     GSTIN itself is valid. The sandbox account is provisioned for a demo
//     GSTIN assigned by Whitebooks (not CompanySettings.gstin -- confirmed
//     the real GSTIN is rejected on this sandbox account, "Invalid
//     authentication token" / NIC error 111 "GSTIN is not registered to
//     this GSP"), so its address must match THAT GSTIN's own state, not
//     CompanySettings' real one. In production getActiveFromParty() falls
//     back to CompanySettings, which is naturally self-consistent there
//     since production credentials are provisioned for the real GSTIN.
//   - Per-item/overall CGST vs IGST split is derived by comparing
//     fromStateCode to toStateCode (intra-state -> CGST+SGST, inter-state ->
//     IGST), since our invoice totals don't track this distinction directly.

const TRANSPORT_MODE_CODES = { Road: '1', Rail: '2', Air: '3', Ship: '4' };

const round2 = (num) => Math.round((Number(num) || 0) * 100) / 100;

const toDDMMYYYY = (date) => {
  const d = new Date(date);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

const gstStateCode = (gstin, label) => {
  const code = Number(String(gstin || '').slice(0, 2));
  if (!gstin || Number.isNaN(code)) {
    throw new Error(`Cannot derive GST state code: ${label} GSTIN is missing or invalid (${gstin})`);
  }
  return code;
};

// Prefers an explicitly-stored GST state code; falls back to deriving one
// from the GSTIN when not set.
const resolveStateCode = (explicitCode, gstin, label) => {
  const parsed = Number(explicitCode);
  if (explicitCode && !Number.isNaN(parsed)) return parsed;
  return gstStateCode(gstin, label);
};

// VEHICLE_NUMBER_PATTERN mirrors NIC's expected format, e.g. "TN01AB1234" or
// "KA05MH1234": 2-letter state code, 1-2 digit RTO code, 1-3 letter series,
// 1-4 digit number.
const VEHICLE_NUMBER_PATTERN = /^[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{1,4}$/;

const buildEwbPayload = ({ invoice, customer, companySettings, transportData, fromParty }) => {
  if (!fromParty?.gstin) {
    throw new Error('fromParty.gstin (the authenticated environment GSTIN) is required');
  }
  if (!companySettings?.companyName) {
    throw new Error('Company settings are not configured');
  }
  if (!customer?.gstin) {
    throw new Error('Customer GSTIN is missing -- required as toGstin');
  }

  const vehicleNo = (transportData.vehicleNumber || '').toUpperCase().replace(/\s+/g, '');
  if (transportData.transportMode === 'Road' && !VEHICLE_NUMBER_PATTERN.test(vehicleNo)) {
    throw new Error(
      `Invalid vehicle number format: "${vehicleNo}". Expected a format like "TN01AB1234" ` +
      '(2-letter state code, 1-2 digit RTO code, 1-3 letter series, 1-4 digit number).'
    );
  }

  // Sandbox's "from" identity is entirely self-contained (GSTIN + address
  // all overridden together) -- its state code must come from ITS OWN GSTIN,
  // never from CompanySettings.gstStateCode, which belongs to the real
  // company and would reintroduce the state/pincode mismatch bug.
  const fromStateCode = fromParty.addr1
    ? gstStateCode(fromParty.gstin, 'company')
    : resolveStateCode(companySettings.gstStateCode, fromParty.gstin, 'company');

  // Goods physically move to the shipping address, not necessarily the
  // billing address -- fall back to billing only if shipping isn't set.
  const shipTo = customer.shippingAddress?.addressLine1 ? customer.shippingAddress : customer.billingAddress;
  const toStateCode = resolveStateCode(shipTo?.stateCode, customer.gstin, 'customer');

  const isIntraState = fromStateCode === toStateCode;

  const totalValue = round2(invoice.taxableAmount - (invoice.totalDiscount || 0));
  const totalTax = round2(invoice.vat || 0);
  const cgstValue = isIntraState ? round2(totalTax / 2) : 0;
  const sgstValue = isIntraState ? round2(totalTax / 2) : 0;
  const igstValue = isIntraState ? 0 : totalTax;
  const totInvValue = round2(invoice.TotalAmount);
  // Residual plug so totInvValue balances against totalValue+taxes (covers
  // roundOff/freight/amortization, which NIC has no dedicated field for).
  const otherValue = round2(totInvValue - (totalValue + cgstValue + sgstValue + igstValue));

  const itemList = invoice.items.map((item) => {
    const itemRate = item.amount > 0 ? round2((item.tax / item.amount) * 100) : 0;
    return {
      productName: item.name,
      productDesc: item.productId?.description || item.name,
      hsnCode: Number(item.hsn_number) || 0,
      quantity: item.qty,
      qtyUnit: (item.unit || 'NOS').toString().toUpperCase().slice(0, 3),
      taxableAmount: round2(item.amount),
      cgstRate: isIntraState ? round2(itemRate / 2) : 0,
      sgstRate: isIntraState ? round2(itemRate / 2) : 0,
      igstRate: isIntraState ? 0 : itemRate,
      cessRate: 0,
      cessNonadvol: 0
    };
  });

  return {
    supplyType: 'O',
    subSupplyType: '1',
    subSupplyDesc: '',
    docType: 'INV',
    docNo: invoice.invoiceNumber,
    docDate: toDDMMYYYY(invoice.invoiceDate),

    fromGstin: fromParty.gstin,
    fromTrdName: fromParty.trdName || companySettings.companyName,
    fromAddr1: fromParty.addr1 || companySettings.address,
    fromAddr2: fromParty.addr2 || '',
    fromPlace: fromParty.place || companySettings.city,
    actFromStateCode: fromStateCode,
    fromPincode: Number(fromParty.pincode || companySettings.pincode) || 0,
    fromStateCode,

    toGstin: customer.gstin,
    toTrdName: customer.name,
    toAddr1: shipTo?.addressLine1 || '',
    toAddr2: shipTo?.addressLine2 || '',
    toPlace: shipTo?.city || '',
    toPincode: Number(shipTo?.pincode) || 0,
    actToStateCode: toStateCode,
    toStateCode,

    transactionType: 1,
    totalValue,
    cgstValue,
    sgstValue,
    igstValue,
    cessValue: 0,
    cessNonAdvolValue: 0,
    totInvValue,
    otherValue,

    transMode: TRANSPORT_MODE_CODES[transportData.transportMode] || '1',
    transDistance: String(transportData.approximateDistance),
    transporterName: transportData.transporterName || '',
    transporterId: transportData.transporterId || '',
    transDocNo: transportData.transportDocumentNumber || '',
    transDocDate: transportData.transportDocumentDate ? toDDMMYYYY(transportData.transportDocumentDate) : '',
    vehicleNo,
    vehicleType: 'R',

    itemList
  };
};

module.exports = { buildEwbPayload };
