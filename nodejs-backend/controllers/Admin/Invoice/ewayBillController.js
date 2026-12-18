const mongoose = require('mongoose');
const EwayBill = require('@models/EwayBill');
const Invoice = require('@models/Invoice');
const CompanySettings = require('@models/CompanySettings');
const whitebooksEwayBillService = require('@utils/whitebooksEwayBillService');
const { buildEwbPayload } = require('@utils/ewayBillPayloadBuilder');

const EWB_THRESHOLD = 50000;
const DOC_MODES = ['Rail', 'Air', 'Ship'];

// NIC's expected vehicle registration format, e.g. "TN01AB1234": 2-letter
// state code, 1-2 digit RTO code, 1-3 letter series, 1-4 digit number.
const VEHICLE_NUMBER_PATTERN = /^[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{1,4}$/;
const isValidVehicleNumber = (vehicleNumber) =>
  VEHICLE_NUMBER_PATTERN.test((vehicleNumber || '').toUpperCase().replace(/\s+/g, ''));

// Dummy validity rule: 1 day per 200km of approximate distance, minimum 1 day.
// Only used by updateEwayBill() -- editing transport details is local-only
// for now and doesn't call the provider again.
const calculateValidUpto = (approximateDistance, fromDate) => {
  const days = Math.max(1, Math.ceil(Number(approximateDistance || 0) / 200));
  const validUpto = new Date(fromDate);
  validUpto.setDate(validUpto.getDate() + days);
  return validUpto;
};

// NIC-style "dd/mm/yyyy hh:mm:ss AM/PM" (confirmed against a real genewaybill
// response, e.g. "31/08/2026 09:33:00 AM") -> Date, preserving the time.
// Falls back to native Date parsing for anything that isn't that shape.
const parseNicDate = (value) => {
  if (!value) return new Date();

  const match = String(value).match(
    /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}):(\d{2})\s*(AM|PM))?/i
  );
  if (match) {
    const [, dd, mm, yyyy, hh, min, sec, ampm] = match;
    let hours = hh ? Number(hh) : 0;
    if (ampm) {
      const isPM = ampm.toUpperCase() === 'PM';
      if (isPM && hours !== 12) hours += 12;
      if (!isPM && hours === 12) hours = 0;
    }
    return new Date(Number(yyyy), Number(mm) - 1, Number(dd), hours, min ? Number(min) : 0, sec ? Number(sec) : 0);
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
};

// Confirmed real response shape:
// { irp, data: { ewayBillNo, ewayBillDate, validUpto, alert }, status_cd, status_desc }
const extractEwbFields = (data) => {
  const ewayBillNumber = data.data?.ewayBillNo ?? data.ewayBillNo ?? data.EwbNo ?? data.ewbNo;
  const ewayBillDateRaw = data.data?.ewayBillDate || data.ewayBillDate || data.EwbDt;
  const validUptoRaw = data.data?.validUpto || data.validUpto || data.ValidUpto;

  if (ewayBillNumber === undefined || ewayBillNumber === null || !ewayBillDateRaw || !validUptoRaw) {
    throw new Error(
      'genewaybill succeeded (status_cd "1") but the expected ewayBillNo/ewayBillDate/validUpto ' +
      `fields were not found in the response. Raw response: ${JSON.stringify(data)}`
    );
  }

  return {
    ewayBillNumber: String(ewayBillNumber),
    ewayBillDate: parseNicDate(ewayBillDateRaw),
    validUpto: parseNicDate(validUptoRaw),
    alert: data.data?.alert || data.alert || data.Alert || ''
  };
};

const generateEwayBill = async (req, res) => {
  try {
    const {
      invoiceId,
      transportMode,
      vehicleNumber,
      transporterId,
      transporterName,
      transportDocumentNumber,
      transportDocumentDate,
      approximateDistance
    } = req.body;

    if (!invoiceId || !mongoose.Types.ObjectId.isValid(invoiceId)) {
      return res.status(400).json({ success: false, message: 'Valid invoiceId is required' });
    }

    const invoice = await Invoice.findOne({ _id: invoiceId, isDeleted: false })
      .populate('billTo')
      .populate('items.productId', 'description');
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    if (Number(invoice.TotalAmount || 0) < EWB_THRESHOLD) {
      return res.status(400).json({
        success: false,
        message: `E-Way Bill can only be generated for invoices with total amount of ₹${EWB_THRESHOLD} or more`
      });
    }

    const existingActive = await EwayBill.findOne({ invoiceId, status: 'ACT' });
    if (existingActive) {
      return res.status(400).json({
        success: false,
        message: 'An active E-Way Bill already exists for this invoice',
        data: existingActive
      });
    }

    if (!transportMode || !['Road', 'Rail', 'Air', 'Ship'].includes(transportMode)) {
      return res.status(400).json({ success: false, message: 'A valid transport mode is required' });
    }

    if (transportMode === 'Road' && !vehicleNumber) {
      return res.status(400).json({ success: false, message: 'Vehicle number is required for Road transport' });
    }

    if (transportMode === 'Road' && !isValidVehicleNumber(vehicleNumber)) {
      return res.status(400).json({
        success: false,
        message: `Invalid vehicle number format: "${vehicleNumber}". Expected a format like "TN01AB1234".`
      });
    }

    if (DOC_MODES.includes(transportMode) && (!transportDocumentNumber || !transportDocumentDate)) {
      return res.status(400).json({
        success: false,
        message: `Transport document number and date are required for ${transportMode} transport`
      });
    }

    if (!approximateDistance || Number(approximateDistance) <= 0) {
      return res.status(400).json({ success: false, message: 'Approximate distance is required' });
    }

    const companySettings = await CompanySettings.findOne().sort({ createdAt: -1 });
    if (!companySettings) {
      return res.status(400).json({ success: false, message: 'Company settings are not configured' });
    }

    let providerResponse;
    let payload;
    try {
      const fromParty = whitebooksEwayBillService.getActiveFromParty();
      payload = buildEwbPayload({
        invoice,
        customer: invoice.billTo,
        companySettings,
        fromParty,
        transportData: {
          transportMode,
          vehicleNumber,
          transporterId,
          transporterName,
          transportDocumentNumber,
          transportDocumentDate,
          approximateDistance
        }
      });

      providerResponse = await whitebooksEwayBillService.generateEwayBill(
        fromParty.gstin,
        payload,
        { invoiceId: invoice._id }
      );
    } catch (providerErr) {
      console.error('Whitebooks E-Way Bill generation failed:', providerErr.message, providerErr.data || '');
      return res.status(502).json({
        success: false,
        message: providerErr.message || 'E-Way Bill provider request failed',
        providerResponse: providerErr.data || null
      });
    }

    const { ewayBillNumber, ewayBillDate, validUpto, alert } = extractEwbFields(providerResponse);

    const ewayBill = new EwayBill({
      invoiceId: invoice._id,
      invoiceNumber: invoice.invoiceNumber,

      ewayBillNumber,
      ewayBillDate,
      validUpto,

      status: 'ACT',
      alert,

      // Snapshot exactly what was filed -- see the model comment for why.
      fromParty: {
        gstin: payload.fromGstin,
        tradeName: payload.fromTrdName,
        addressLine1: payload.fromAddr1,
        addressLine2: payload.fromAddr2,
        place: payload.fromPlace,
        pincode: String(payload.fromPincode || ''),
        stateCode: String(payload.fromStateCode || '')
      },
      toParty: {
        gstin: payload.toGstin,
        tradeName: payload.toTrdName,
        addressLine1: payload.toAddr1,
        addressLine2: payload.toAddr2,
        place: payload.toPlace,
        pincode: String(payload.toPincode || ''),
        stateCode: String(payload.toStateCode || '')
      },

      transportMode,
      vehicleNumber: vehicleNumber || '',
      transporterId: transporterId || '',
      transporterName: transporterName || '',
      transportDocumentNumber: transportDocumentNumber || '',
      transportDocumentDate: transportDocumentDate ? new Date(transportDocumentDate) : null,

      approximateDistance: Number(approximateDistance),

      generatedBy: req.user,
      generatedAt: new Date()
    });

    await ewayBill.save();

    return res.status(201).json({
      success: true,
      message: 'E-Way Bill created successfully',
      data: ewayBill
    });
  } catch (err) {
    console.error('Generate E-Way Bill error:', err);
    return res.status(500).json({
      success: false,
      message: 'Error generating E-Way Bill',
      error: err.message
    });
  }
};

const getEwayBill = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Valid E-Way Bill id is required' });
    }

    const ewayBill = await EwayBill.findById(id);
    if (!ewayBill) {
      return res.status(404).json({ success: false, message: 'E-Way Bill not found' });
    }

    return res.status(200).json({
      success: true,
      data: ewayBill
    });
  } catch (err) {
    console.error('Get E-Way Bill error:', err);
    return res.status(500).json({
      success: false,
      message: 'Error fetching E-Way Bill',
      error: err.message
    });
  }
};

const updateEwayBill = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Valid E-Way Bill id is required' });
    }

    const ewayBill = await EwayBill.findById(id);
    if (!ewayBill) {
      return res.status(404).json({ success: false, message: 'E-Way Bill not found' });
    }

    if (ewayBill.status === 'CNL') {
      return res.status(400).json({ success: false, message: 'A cancelled E-Way Bill cannot be edited' });
    }

    const {
      transportMode,
      vehicleNumber,
      transporterId,
      transporterName,
      transportDocumentNumber,
      transportDocumentDate,
      approximateDistance
    } = req.body;

    if (!transportMode || !['Road', 'Rail', 'Air', 'Ship'].includes(transportMode)) {
      return res.status(400).json({ success: false, message: 'A valid transport mode is required' });
    }

    if (transportMode === 'Road' && !vehicleNumber) {
      return res.status(400).json({ success: false, message: 'Vehicle number is required for Road transport' });
    }

    if (transportMode === 'Road' && !isValidVehicleNumber(vehicleNumber)) {
      return res.status(400).json({
        success: false,
        message: `Invalid vehicle number format: "${vehicleNumber}". Expected a format like "TN01AB1234".`
      });
    }

    if (DOC_MODES.includes(transportMode) && (!transportDocumentNumber || !transportDocumentDate)) {
      return res.status(400).json({
        success: false,
        message: `Transport document number and date are required for ${transportMode} transport`
      });
    }

    if (!approximateDistance || Number(approximateDistance) <= 0) {
      return res.status(400).json({ success: false, message: 'Approximate distance is required' });
    }

    ewayBill.transportMode = transportMode;
    ewayBill.vehicleNumber = vehicleNumber || '';
    ewayBill.transporterId = transporterId || '';
    ewayBill.transporterName = transporterName || '';
    ewayBill.transportDocumentNumber = transportDocumentNumber || '';
    ewayBill.transportDocumentDate = transportDocumentDate ? new Date(transportDocumentDate) : null;
    ewayBill.approximateDistance = Number(approximateDistance);
    ewayBill.validUpto = calculateValidUpto(approximateDistance, ewayBill.ewayBillDate);

    await ewayBill.save();

    return res.status(200).json({
      success: true,
      message: 'E-Way Bill updated successfully',
      data: ewayBill
    });
  } catch (err) {
    console.error('Update E-Way Bill error:', err);
    return res.status(500).json({
      success: false,
      message: 'Error updating E-Way Bill',
      error: err.message
    });
  }
};

// NIC cancellation reason codes: 1=Duplicate, 2=Order Cancelled,
// 3=Data Entry Mistake, 4=Others.
const CANCEL_REASON_CODES = ['1', '2', '3', '4'];

// Real-time cancellation: calls the provider first, and only marks our
// record CNL if the provider confirms it. A cancelled bill stays in history
// (see the partial unique index on EwayBill.invoiceId) so a fresh bill can
// be generated for the same invoice afterwards.
const cancelEwayBill = async (req, res) => {
  try {
    const { id } = req.params;
    const { cancelReasonCode, cancelRemarks } = req.body;

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Valid E-Way Bill id is required' });
    }

    const ewayBill = await EwayBill.findById(id);
    if (!ewayBill) {
      return res.status(404).json({ success: false, message: 'E-Way Bill not found' });
    }

    if (ewayBill.status === 'CNL') {
      return res.status(400).json({ success: false, message: 'This E-Way Bill is already cancelled' });
    }

    if (!cancelReasonCode || !CANCEL_REASON_CODES.includes(String(cancelReasonCode))) {
      return res.status(400).json({
        success: false,
        message: 'A valid cancellation reason is required (1=Duplicate, 2=Order Cancelled, 3=Data Entry Mistake, 4=Others)'
      });
    }

    try {
      const fromParty = whitebooksEwayBillService.getActiveFromParty();
      await whitebooksEwayBillService.cancelEwayBill(
        fromParty.gstin,
        ewayBill.ewayBillNumber,
        String(cancelReasonCode),
        cancelRemarks || '',
        { invoiceId: ewayBill.invoiceId, ewayBillId: ewayBill._id }
      );
    } catch (providerErr) {
      console.error('Whitebooks E-Way Bill cancellation failed:', providerErr.message, providerErr.data || '');
      return res.status(502).json({
        success: false,
        message: providerErr.message || 'E-Way Bill provider cancellation failed',
        providerResponse: providerErr.data || null
      });
    }

    ewayBill.status = 'CNL';
    ewayBill.cancelledAt = new Date();
    ewayBill.cancellationReason = cancelRemarks || '';
    await ewayBill.save();

    return res.status(200).json({
      success: true,
      message: 'E-Way Bill cancelled successfully',
      data: ewayBill
    });
  } catch (err) {
    console.error('Cancel E-Way Bill error:', err);
    return res.status(500).json({
      success: false,
      message: 'Error cancelling E-Way Bill',
      error: err.message
    });
  }
};

// Local-only cleanup utility (e.g. removing bad test data) -- does NOT call
// the provider. Real cancellation must go through cancelEwayBill() above so
// our record only changes after the provider confirms it.
const deleteEwayBill = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Valid E-Way Bill id is required' });
    }

    const ewayBill = await EwayBill.findByIdAndDelete(id);
    if (!ewayBill) {
      return res.status(404).json({ success: false, message: 'E-Way Bill not found' });
    }

    return res.status(200).json({
      success: true,
      message: 'E-Way Bill deleted successfully'
    });
  } catch (err) {
    console.error('Delete E-Way Bill error:', err);
    return res.status(500).json({
      success: false,
      message: 'Error deleting E-Way Bill',
      error: err.message
    });
  }
};

const getEwayBillByInvoice = async (req, res) => {
  try {
    const { invoiceId } = req.params;

    if (!invoiceId || !mongoose.Types.ObjectId.isValid(invoiceId)) {
      return res.status(400).json({ success: false, message: 'Valid invoiceId is required' });
    }

    const ewayBill = await EwayBill.findOne({ invoiceId, status: 'ACT' }).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      data: ewayBill || null
    });
  } catch (err) {
    console.error('Get E-Way Bill error:', err);
    return res.status(500).json({
      success: false,
      message: 'Error fetching E-Way Bill',
      error: err.message
    });
  }
};

// Shape the print-details payload for a given EwayBill doc + its Invoice.
// Shared by both no-auth "print details" endpoints below.
const buildEwayBillPrintPayload = (ewayBill, invoice) => ({
  ewayBill,
  invoice: {
    id: invoice._id,
    invoiceNumber: invoice.invoiceNumber,
    invoiceDate: invoice.invoiceDate,
    taxableAmount: invoice.taxableAmount,
    totalDiscount: invoice.totalDiscount,
    vat: invoice.vat,
    TotalAmount: invoice.TotalAmount,
    items: invoice.items.map((item) => ({
      name: item.name,
      description: item.productId?.description || '',
      hsn_number: item.hsn_number,
      qty: item.qty,
      unit: item.unit,
      rate: item.rate,
      amount: item.amount,
      tax: item.tax
    }))
  }
});

// Everything a printable E-Way Bill copy needs in one call: the bill itself
// (including the fromParty/toParty snapshot taken at generation time -- see
// the model comment for why that's used instead of live CompanySettings/
// Customer data) plus the associated invoice's line items and amounts.
// No-auth, same pattern as GET /invoices/details/:id, so it can be opened
// directly in a new print tab without needing the app's auth token.
const getEwayBillPrintDetails = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Valid E-Way Bill id is required' });
    }

    const ewayBill = await EwayBill.findById(id).lean();
    if (!ewayBill) {
      return res.status(404).json({ success: false, message: 'E-Way Bill not found' });
    }

    const invoice = await Invoice.findById(ewayBill.invoiceId)
      .populate('items.productId', 'description');
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Related invoice not found' });
    }

    return res.status(200).json({
      success: true,
      data: buildEwayBillPrintPayload(ewayBill, invoice)
    });
  } catch (err) {
    console.error('Get E-Way Bill print details error:', err);
    return res.status(500).json({
      success: false,
      message: 'Error fetching E-Way Bill print details',
      error: err.message
    });
  }
};

// No-auth: used by the invoice print page (ViewInvoice.tsx) to check whether
// an ACTIVE e-way bill exists for a given invoice and, if so, fetch everything
// needed to render it as an extra printed page. Returns data: null (HTTP 200,
// not an error) when no active e-way bill exists for the invoice -- the
// frontend treats that as "not enabled" and skips the extra page/number.
const getEwayBillPrintDetailsByInvoice = async (req, res) => {
  try {
    const { invoiceId } = req.params;

    if (!invoiceId || !mongoose.Types.ObjectId.isValid(invoiceId)) {
      return res.status(400).json({ success: false, message: 'Valid invoiceId is required' });
    }

    const ewayBill = await EwayBill.findOne({ invoiceId, status: 'ACT' }).lean();
    if (!ewayBill) {
      return res.status(200).json({ success: true, data: null });
    }

    const invoice = await Invoice.findById(ewayBill.invoiceId)
      .populate('items.productId', 'description');
    if (!invoice) {
      return res.status(200).json({ success: true, data: null });
    }

    return res.status(200).json({
      success: true,
      data: buildEwayBillPrintPayload(ewayBill, invoice)
    });
  } catch (err) {
    console.error('Get E-Way Bill print details by invoice error:', err);
    return res.status(500).json({
      success: false,
      message: 'Error fetching E-Way Bill print details',
      error: err.message
    });
  }
};

module.exports = {
  generateEwayBill,
  getEwayBillByInvoice,
  getEwayBill,
  getEwayBillPrintDetails,
  getEwayBillPrintDetailsByInvoice,
  updateEwayBill,
  cancelEwayBill,
  deleteEwayBill
};
