const mongoose = require('mongoose');
const Invoice = require('@models/Invoice');
const Quotation = require('@models/Quotation');
const { validationResult } = require('express-validator');
const InvoicePayment = require('@models/InvoicePayment');
const Signature = require('@models/Signature');
const CreditNote = require('@models/CreditNote');
const PaymentMode = require('@models/PaymentMode');
const Inventory = require('@models/Inventory');
const Customer = require('@models/Customer');
const DeliveryChallan = require('@models/DeliveryChallan');
const BankDetail = require('@models/BankDetail');
const BankTransaction = require('@models/BankTransaction');
const GeneralSetting = require('@models/GeneralSetting');
const CompanySettings = require('@models/CompanySettings');
const saleOrder = require('@models/SaleOrder');
const EwayBill = require('@models/EwayBill');
const { sendMail } = require("@utils/mailer");
const MRIN = require('@models/MRIN');
const FinalGood = require('@models/FinalGood');
const FinalGoodLog = require('@models/FinalGoodLog');
const ExcelJS = require('exceljs');
const SaleOrder = require('../../../models/SaleOrder');
const getImageUrl = require("@utils/getImageUrl");
const generateDocId = require('@utils/generateDocId');

// Auto calculate totals
const round4 = (num) => Math.round(num * 10000) / 10000;

const createInvoice = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({ errors: errors.array() });
    }

    const {
      // invoiceNumber,
      invoiceDate,
      dueDate,
      saleOrder,
      referenceNo,
      deliveryNote,
      buyersOrderNo,
      dispatchDocNo,
      dispatchThrough,
      termsOfDelivery,
      items,
      payment_method,
      notes,
      termsAndCondition,
      taxableAmount,
      TotalAmount,
      vat,
      totalDiscount,
      roundOff,
      bank,
      isRecurring,
      repeatEvery,
      customIntervalNumber,
      customIntervalType,
      startOn,
      endsOn,
      neverExpire,
      stopped,
      sign_type,
      signatureName,
      signatureId,
      billFrom,
      billTo,
      status,
      payment_date,
      payment_notes,
      currencyId,
      taxBreakdown,
      amortization,
      freight,
      createdById,
      purchaseValue,
    } = req.body;


    const customerId = req.user;
    const userId = req.user;

    // Check for duplicate invoiceNumber if provided
    // if (invoiceNumber) {
    //   const existingInvoice = await Invoice.findOne({ invoiceNumber });
    //   if (existingInvoice) {
    //     await session.abortTransaction();
    //     session.endSession();
    //     return res.status(400).json({
    //       success: false,
    //       message: `Invoice number ${invoiceNumber} already exists`,
    //       errors: { invoiceNumber: `Invoice number ${invoiceNumber} already exists` }
    //     });
    //   }
    // }

    let calculatedTaxableAmount = round4(
      taxableAmount ?? items.reduce((sum, item) => sum + (item.rate * item.qty), 0)
    );

    let calculatedTotalDiscount = round4(
      totalDiscount ?? items.reduce((sum, item) => sum + (item.discount || 0), 0)
    );

    let calculatedVat = round4(
      vat ?? items.reduce((sum, item) => sum + (item.tax || 0), 0)
    );

    let calculatedTotalAmount = round4(
      TotalAmount ?? (calculatedTaxableAmount + calculatedVat - calculatedTotalDiscount)
    );

    // let calculatedTaxableAmount = taxableAmount || items.reduce((sum, item) => sum + (item.rate * item.qty), 0);
    // let calculatedTotalDiscount = totalDiscount || items.reduce((sum, item) => sum + (item.discount || 0), 0);
    // let calculatedVat = vat || items.reduce((sum, item) => sum + (item.tax || 0), 0);
    // let calculatedTotalAmount = TotalAmount || (calculatedTaxableAmount + calculatedVat - calculatedTotalDiscount);

    // Signature Handling
    let signatureImage = null;
    let savedSignatureId = null;
    if (sign_type === 'eSignature' && req.file) {
      signatureImage = req.file.path;
    } else if (sign_type === 'digitalSignature' && signatureId) {
      savedSignatureId = signatureId;
    }

    // Calculate nextRecurringDate if recurring is enabled
    let nextRecurringDate = null;
    if (isRecurring) {
      const startDate = startOn ? new Date(startOn) : new Date();
      if (repeatEvery && repeatEvery !== 'custom') {
        nextRecurringDate = startDate;
      } else if (repeatEvery === 'custom' && customIntervalNumber && customIntervalType) {
        nextRecurringDate = startDate;
      }
    }

    // Parse taxBreakdown if it's a string
    let parsedTaxBreakdown = {};
    if (taxBreakdown) {
      try {
        parsedTaxBreakdown = typeof taxBreakdown === 'string'
          ? JSON.parse(taxBreakdown)
          : taxBreakdown;
      } catch (e) {
        console.error('Error parsing taxBreakdown:', e);
      }
    }

    // -------------------------------------------------------------------------
    // Process items + isSold Logic per MRIN
    //
    // isSold is only set true when cumulative soldQty >= shopOrderQty
    //   invoice1 qty=30 → soldQty=30,  isSold=false  (30  < 100)
    //   invoice2 qty=20 → soldQty=50,  isSold=false  (50  < 100)
    //   invoice3 qty=50 → soldQty=100, isSold=true   (100 >= 100)
    // -------------------------------------------------------------------------
    const processedItems = await Promise.all(items.map(async (item) => {
      let itemTaxBreakdown = item.taxBreakdown || [];
      if (item.taxBreakdown && typeof item.taxBreakdown === 'string') {
        try {
          itemTaxBreakdown = JSON.parse(item.taxBreakdown);
        } catch (e) {
          console.error('Error parsing item taxBreakdown:', e);
          itemTaxBreakdown = [];
        }
      }

      if (item.mrin) {
        try {
          const mrinDoc = await MRIN.findById(item.mrin).session(session);

          if (mrinDoc) {
            const shopOrderQty = Number(mrinDoc.shopOrderQty) || 0;
            const previousSoldQty = Number(mrinDoc.soldQty) || 0;
            const newSoldQty = previousSoldQty + Number(item.qty);
            const isSold = newSoldQty >= shopOrderQty;

            await MRIN.findByIdAndUpdate(
              item.mrin,
              {
                $set: {
                  soldQty: newSoldQty,
                  isSold: isSold
                }
              },
              { session }
            );

            // console.log(
            //   `MRIN ${item.mrin} | shopOrderQty: ${shopOrderQty} | ` +
            //   `previousSoldQty: ${previousSoldQty} | thisInvoiceQty: ${item.qty} | ` +
            //   `newSoldQty: ${newSoldQty} | isSold: ${isSold}`
            // );
          }
        } catch (e) {
          console.error(`Error updating MRIN ${item.mrin}:`, e);
        }
      }

      return {
        id: item.id,
        mrin: item.mrin,
        name: item.name,
        productId: item.productId,
        code: item.code,
        hsn_number: item.hsn_number,
        key: item.key,
        qty: Number(item.qty),
        unit: item.unit,
        rate: Number(item.rate),
        discount: Number(item.discount || 0),
        discount_type: item.discount_type,
        discount_value: Number(item.discount_value || 0),
        tax: Number(item.tax || 0),
        tax_group_id: item.tax_group_id && item.tax_group_id !== ''
          ? item.tax_group_id
          : undefined,
        taxBreakdown: itemTaxBreakdown,
        amount: round4(item.amount ?? (item.rate * item.qty)),
        currencyId: item.currencyId || currencyId,
        currencySymbol: item.currencySymbol
      };
    }));

    // Generate purchaseOrderId
    const invoiceNumber = await generateDocId("INV", session);

    // Create invoice
    const invoice = new Invoice({
      invoiceNumber,
      customerId,
      invoiceDate: new Date(invoiceDate),
      dueDate: dueDate ? new Date(dueDate) : null,
      referenceNo: referenceNo || '',
      items: processedItems,   // usedLogs is still missing here, filled in below
      saleOrder: saleOrder || null,
      deliveryNote,
      buyersOrderNo,
      dispatchDocNo,
      dispatchThrough,
      termsOfDelivery,
      status: "UNPAID",
      statusFlag: status || 'DRAFT',
      payment_method,
      taxableAmount: req.body.subTotal || calculatedTaxableAmount,
      TotalAmount: req.body.grandTotal || calculatedTotalAmount,
      vat: req.body.totalTax || calculatedVat,
      totalDiscount: req.body.totalDiscount || calculatedTotalDiscount,
      roundOff: roundOff || false,
      isEligibleEWB: (req.body.grandTotal || calculatedTotalAmount) >= 50000,
      bank: bank || null,
      notes: notes || '',
      termsAndCondition: termsAndCondition || '',
      currencyId: currencyId || null,
      taxBreakdown: parsedTaxBreakdown,
      isRecurring: isRecurring || false,
      repeatEvery: isRecurring ? repeatEvery : null,
      customIntervalNumber: isRecurring ? customIntervalNumber : null,
      customIntervalType: isRecurring ? customIntervalType : null,
      startOn: isRecurring ? (startOn ? new Date(startOn) : new Date()) : null,
      endsOn: isRecurring ? (endsOn ? new Date(endsOn) : null) : null,
      neverExpire: isRecurring ? (neverExpire || false) : false,
      stopped: isRecurring ? (stopped || false) : false,
      nextRecurringDate,
      sign_type: sign_type || 'none',
      signatureName: sign_type === 'eSignature' ? signatureName : null,
      signatureImage,
      signatureId: sign_type === 'digitalSignature' ? savedSignatureId : null,
      billFrom,
      billTo,
      userId,
      amortization: Number(amortization) || 0,
      freight: Number(freight) || 0,
      createdById,
      purchaseValue: Number(purchaseValue) || 0
    });

    await invoice.save({ session });

    // -------------------------------------------------------------------------
    // STEP 1: Deduct from regular Inventory
    // -------------------------------------------------------------------------
    for (const item of items) {
      const productId = item.productId || item.id;
      if (!productId) continue;

      let inventory = null;
      if (mongoose.Types.ObjectId.isValid(productId)) {
        inventory = await Inventory.findOne({
          productId: new mongoose.Types.ObjectId(productId),
          isDeleted: false
        }).session(session);
      }

      if (!inventory || inventory.quantity < item.qty) continue;

      const previousQuantity = inventory.quantity;
      inventory.quantity -= item.qty;

      inventory.inventory_history.push({
        unitId: item.unit || null,
        quantity: previousQuantity,
        notes: `Stock reduced due to Invoice #${invoice.referenceNo || invoice._id}`,
        type: 'stock_out',
        adjustment: -item.qty,
        referenceId: invoice._id,
        referenceType: 'invoice',
        createdBy: userId
      });

      await inventory.save({ session });
    }


    // -------------------------------------------------------------------------
    // STEP 2: Deduct from FinalGood + FinalGoodLog using FIFO
    // (Across all MRINs of the Sale Order up to Invoice Date)
    // -------------------------------------------------------------------------
    const usedLogsByItemId = {};

    for (const item of items) {
      const productId = item.productId || item.id;
      if (!productId || !mongoose.Types.ObjectId.isValid(productId)) continue;

      let qtyToDeduct = Number(item.qty);
      if (qtyToDeduct <= 0) continue;

      // Find FinalGood
      const finalGood = await FinalGood.findOne({
        productId: new mongoose.Types.ObjectId(productId),
        isDeleted: false
      }).session(session);

      if (!finalGood) {
        console.warn(`FinalGood not found for productId: ${productId}`);
        continue;
      }

      if (finalGood.quantity < qtyToDeduct) {
        await session.abortTransaction();
        session.endSession();

        return res.status(400).json({
          success: false,
          message: `Insufficient FinalGood stock for ${item.name}. Available: ${finalGood.quantity}, Required: ${qtyToDeduct}`
        });
      }

      // ----------------------------------------------------------
      // Find all MRINs for this Sale Order + Product
      // ----------------------------------------------------------
      const mrins = await MRIN.find({
        saleOrderId: saleOrder,
        finalGood: productId
      })
        .select("_id")
        .session(session);

      const mrinIds = mrins.map(m => m._id);

      if (!mrinIds.length) {
        await session.abortTransaction();
        session.endSession();

        return res.status(400).json({
          success: false,
          message: `No MRIN found for ${item.name}`
        });
      }

      // ----------------------------------------------------------
      // Invoice Date (End of Day)
      // ----------------------------------------------------------
      const invoiceEndDate = new Date(invoiceDate);
      invoiceEndDate.setHours(23, 59, 59, 999);

      // ----------------------------------------------------------
      // FIFO Logs
      // ----------------------------------------------------------
      const fifoLogs = await FinalGoodLog.find({
        productId: new mongoose.Types.ObjectId(productId),
        mrin: { $in: mrinIds },
        availableQty: { $gt: 0 },
        createdAt: { $lte: invoiceEndDate }
      })
        .sort({ createdAt: 1 })
        .session(session);

      const usedLogs = [];

      for (const log of fifoLogs) {

        if (qtyToDeduct <= 0) break;
        const previousAvailableQty = log.availableQty;
        const qtyUsed = Math.min(log.availableQty, qtyToDeduct);
        // Reduce available qty
        log.availableQty -= qtyUsed;
        qtyToDeduct -= qtyUsed;

        usedLogs.push({
          logId: log._id,
          qtyUsed,
          mrin: log.mrin,
          routeCard: log.routeCard
        });

        await log.save({session});

        // =====================================================
        // CREATE INVOICE HISTORY LOG
        // =====================================================

      }

      if (qtyToDeduct > 0) {
        await session.abortTransaction();
        session.endSession();

        return res.status(400).json({
          success: false,
          message: `Insufficient available quantity in FinalGood Logs for ${item.name}`
        });
      }

      usedLogsByItemId[item.id] = usedLogs;

      // ----------------------------------------------------------
      // Deduct FinalGood Stock
      // ----------------------------------------------------------
      const previousQty = finalGood.quantity;

      finalGood.quantity -= Number(item.qty);

      finalGood.stock_history.push({
        unitId: item.unit || null,
        quantity: previousQty,
        notes: `Stock reduced due to Invoice #${invoice.referenceNo || invoice._id}`,
        type: "stock_out",
        adjustment: -Number(item.qty),
        referenceId: invoice._id,
        referenceType: "invoice",
        createdBy: userId
      });

      await finalGood.save({session});

      await FinalGoodLog.create([{
        productId: finalGood.productId,

        mrin: usedLogs.length ? usedLogs[0].mrin : null,

        routeCard: usedLogs.length ? usedLogs[0].routeCard : null,

        invoice: invoice._id,

        openingQty: previousQty,

        availableQty: finalGood.quantity,

        note: `Invoice ${invoice.invoiceNumber} | Qty Issued: ${item.qty}`,

        traceability: usedLogs
          .map(x => `${x.logId} (${x.qtyUsed})`)
          .join(", "),

        userId
      }], {session});
    }



    // -------------------------------------------------------------------------
    // STEP 3: Add Invoice Payment if status is PAID (unchanged)
    // -------------------------------------------------------------------------
    if ((status && status.toUpperCase() === 'PAID') || (!status && req.body.status === 'PAID')) {
      const invoicePayment = new InvoicePayment({
        invoiceId: invoice._id,
        amount: invoice.TotalAmount,
        payment_method,
        received_on: payment_date ? new Date(payment_date) : new Date(),
        notes: payment_notes || 'Full payment received upon invoice creation',
        received_by: userId
      });

      await invoicePayment.save({ session });
    }

    await session.commitTransaction();
    session.endSession();

    res.status(201).json({
      message: 'Invoice created successfully and inventory updated',
      data: invoice
    });

    // -------------------------------------------------------------------------
    // STEP 4: Send email if status is SENT (runs after transaction committed)
    // -------------------------------------------------------------------------
    const billToUser = await User.findById(billTo);
    if (billToUser?.email && process.env.SMTP_EMAIL && process.env.SMTP_PASSWORD) {
      if ((status && status.toUpperCase() === 'SENT') || (!status && req.body.status === 'SENT')) {
        try {
          const mailOptions = {
            from: `"Your Company" <${process.env.SMTP_EMAIL}>`,
            to: billToUser.email,
            cc: req.body.cc || undefined,
            subject: req.body.subject || `Invoice #${invoice.invoiceNumber || invoice.referenceNo}`,
            html: req.body.htmlContent || `
              <h3>Hello ${billToUser.name},</h3>
              <p>Your invoice has been generated and sent to you.</p>
              <p><strong>Reference No:</strong> ${invoice.referenceNo}</p>
              <p><strong>Total Amount:</strong> ${invoice.TotalAmount}</p>
              <p><strong>Status:</strong> ${invoice.status}</p>
              <p><strong>Invoice Date:</strong> ${new Date(invoice.invoiceDate).toLocaleDateString()}</p>
              ${invoice.dueDate ? `<p><strong>Due Date:</strong> ${new Date(invoice.dueDate).toLocaleDateString()}</p>` : ""}
              <br>
              <p>Best Regards,<br>Your Company</p>
            `
          };

          if (req.body.sendAttachment) {
            mailOptions.attachments = [
              {
                filename: `Invoice-${invoice._id}.pdf`,
                path: `${process.env.INVOICE_UPLOAD_PATH || "./uploads/invoices"}/${invoice._id}.pdf`
              }
            ];
          }

          await sendMail(mailOptions);
          console.log(`Invoice email sent to ${billToUser.email}`);
        } catch (emailErr) {
          console.error("Failed to send invoice email (SENT):", emailErr.message);
        }
      }
    }

  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    console.error('Create invoice error:', err);
    res.status(500).json({ message: 'Error creating invoice', error: err.message });
  }
};

const updateInvoiceStatus = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { invoiceId, status } = req.body;

    if (!invoiceId || !status) {
      return res.status(400).json({ message: 'Invoice ID and new status are required' });
    }

    const invoice = await Invoice.findById(invoiceId).session(session);
    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }

    // Update the status
    invoice.statusFlag = status.toUpperCase();
    await invoice.save({ session });

    await session.commitTransaction();
    session.endSession();

    res.status(200).json({
      message: `Invoice status updated to ${status}`,
      data: invoice
    });



  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    console.error('Update invoice status error:', err);
    res.status(500).json({ message: 'Error updating invoice status', error: err.message });
  }
};

const sendInvoiceEmail = async (req, res) => {
  try {
    const {
      invoiceId,
      to,
      cc,
      subject,
      htmlContent,
      sendAttachment = false
    } = req.body;

    if (!invoiceId || !to || !subject || !htmlContent) {
      return res.status(400).json({ message: "Required fields missing" });
    }
    const companySettings = await CompanySettings.findOne().sort({ createdAt: -1 });
    const companyName = companySettings?.companyName || "Dreams Technogoies";

    // Convert comma separated string into array
    const toEmails = to
      .split(",")
      .map(email => email.trim())
      .filter(email => email);

    const ccEmails = cc
      .split(",")
      .map(email => email.trim())
      .filter(email => email);

    // Prepare mail options
    const mailOptions = {
      from: `"${companyName}" <${process.env.SMTP_EMAIL}>`,
      to: toEmails,
      cc: ccEmails || undefined,
      subject,
      html: htmlContent,
    };

    // Add attachment if requested
    if (sendAttachment) {
      mailOptions.attachments = [
        {
          filename: `Invoice-${invoiceId}.pdf`,
          path: `${process.env.INVOICE_UPLOAD_PATH || "./uploads/invoices"}/${invoiceId}.pdf`
        }
      ];
    }

    // Send email
    await sendMail(mailOptions);

    const updatedInvoice = await Invoice.findByIdAndUpdate(
      invoiceId,
      {
        statusFlag: "SENT",
      },
      { new: true }
    );

    if (!updatedInvoice) {
      return res.status(404).json({ message: "Invoice not found" });
    }

    res.status(200).json({
      success: true,
      message: "Invoice email sent and status updated to 'sent'",
      data: updatedInvoice
    });
  } catch (err) {
    console.error("Failed to send invoice email:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to send invoice email",
      error: err.message
    });
  }
};

const updateInvoice = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({ errors: errors.array() });
    }

    const invoiceId = req.params.id;
    const userId = req.user;

    const {
      invoiceDate,
      dueDate,
      referenceNo,
      items,
      payment_method,
      notes,
      termsAndCondition,
      taxableAmount,
      TotalAmount,
      vat,
      totalDiscount,
      roundOff,
      bank,
      status,
      billFrom,
      billTo,
      payment_date,
      payment_notes,
      updatedById
    } = req.body;

    const existingInvoice = await Invoice.findById(invoiceId).session(session);
    if (!existingInvoice) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({ message: 'Invoice not found' });
    }

    // =========================================================
    // STEP 1: REVERSE OLD STOCK
    // =========================================================
    for (const oldItem of existingInvoice.items) {
      const productId = oldItem.productId || oldItem.id;
      if (!productId || !mongoose.Types.ObjectId.isValid(productId)) continue;

      const qty = Number(oldItem.qty);

      // -------- Inventory Restore --------
      const inventory = await Inventory.findOne({
        productId: new mongoose.Types.ObjectId(productId),
        isDeleted: false
      }).session(session);

      if (inventory) {
        const prevQty = inventory.quantity;
        inventory.quantity += qty;

        inventory.inventory_history.push({
          unitId: oldItem.unit || null,
          quantity: prevQty,
          notes: `Reversed (Update) Invoice #${invoiceId}`,
          type: 'stock_in',
          adjustment: qty,
          referenceId: invoiceId,
          referenceType: 'invoice_update_reverse',
          createdBy: userId
        });

        await inventory.save({ session });
      }

      // -------- FinalGood Restore --------
      const finalGood = await FinalGood.findOne({
        productId: new mongoose.Types.ObjectId(productId),
        isDeleted: false
      }).session(session);

      if (finalGood) {
        const prevQty = finalGood.quantity;
        finalGood.quantity += qty;

        finalGood.stock_history.push({
          unitId: oldItem.unit || null,
          quantity: prevQty,
          notes: `Reversed (Update) Invoice #${invoiceId}`,
          type: 'stock_in',
          adjustment: qty,
          referenceId: invoiceId,
          referenceType: 'invoice_update_reverse',
          createdBy: userId
        });

        await finalGood.save({ session });
      }

      // -------- MRIN Restore --------
      if (oldItem.mrin) {
        const mrinDoc = await MRIN.findById(oldItem.mrin).session(session);
        if (mrinDoc) {
          const newSoldQty = Math.max(0, (mrinDoc.soldQty || 0) - qty);
          const isSold = newSoldQty >= (mrinDoc.shopOrderQty || 0);

          await MRIN.findByIdAndUpdate(
            oldItem.mrin,
            { soldQty: newSoldQty, isSold },
            { session }
          );
        }
      }
    }

    // =========================================================
    // STEP 2: CALCULATIONS
    // =========================================================
    let calculatedTaxableAmount = taxableAmount || 0;
    let calculatedVat = vat || 0;
    let calculatedTotalDiscount = totalDiscount || 0;
    let calculatedTotalAmount = TotalAmount || 0;

    if (!taxableAmount || !TotalAmount) {
      calculatedTaxableAmount = items.reduce((sum, i) => sum + (i.rate * i.qty), 0);
      calculatedTotalDiscount = items.reduce((sum, i) => sum + (i.discount || 0), 0);
      calculatedVat = items.reduce((sum, i) => sum + (i.tax || 0), 0);
      calculatedTotalAmount = calculatedTaxableAmount + calculatedVat - calculatedTotalDiscount;
    }

    // =========================================================
    // STEP 3: UPDATE INVOICE
    // =========================================================
    const updatedInvoice = await Invoice.findByIdAndUpdate(
      invoiceId,
      {
        invoiceDate: invoiceDate ? new Date(invoiceDate) : existingInvoice.invoiceDate,
        dueDate: dueDate ? new Date(dueDate) : null,
        referenceNo: referenceNo || '',
        items,
        status: status || existingInvoice.status,
        payment_method,
        taxableAmount: calculatedTaxableAmount,
        TotalAmount: calculatedTotalAmount,
        vat: calculatedVat,
        totalDiscount: calculatedTotalDiscount,
        roundOff: roundOff || false,
        isEligibleEWB: calculatedTotalAmount >= 50000,
        bank: bank || null,
        notes: notes || '',
        termsAndCondition: termsAndCondition || '',
        billFrom,
        billTo,
        updatedById,
        userId
      },
      { new: true, session }
    );

    // =========================================================
    // STEP 4: APPLY NEW STOCK
    // =========================================================
    for (const item of items) {
      const productId = item.productId || item.id;
      if (!productId || !mongoose.Types.ObjectId.isValid(productId)) continue;

      const qty = Number(item.qty);

      // -------- Inventory Deduct --------
      const inventory = await Inventory.findOne({
        productId: new mongoose.Types.ObjectId(productId),
        isDeleted: false
      }).session(session);

      if (inventory && inventory.quantity >= qty) {
        const prevQty = inventory.quantity;
        inventory.quantity -= qty;

        inventory.inventory_history.push({
          unitId: item.unit || null,
          quantity: prevQty,
          notes: `Updated Invoice #${invoiceId}`,
          type: 'stock_out',
          adjustment: -qty,
          referenceId: invoiceId,
          referenceType: 'invoice_update',
          createdBy: userId
        });

        await inventory.save({ session });
      } else {
        throw new Error(`Insufficient Inventory for ${item.name}`);
      }

      // -------- FinalGood Deduct --------
      const finalGood = await FinalGood.findOne({
        productId: new mongoose.Types.ObjectId(productId),
        isDeleted: false
      }).session(session);

      if (finalGood && finalGood.quantity >= qty) {
        const prevQty = finalGood.quantity;
        finalGood.quantity -= qty;

        finalGood.stock_history.push({
          unitId: item.unit || null,
          quantity: prevQty,
          notes: `Updated Invoice #${invoiceId}`,
          type: 'stock_out',
          adjustment: -qty,
          referenceId: invoiceId,
          referenceType: 'invoice_update',
          createdBy: userId
        });

        await finalGood.save({ session });
      } else {
        throw new Error(`Insufficient FinalGood for ${item.name}`);
      }

      // -------- MRIN Update --------
      if (item.mrin) {
        const mrinDoc = await MRIN.findById(item.mrin).session(session);
        if (mrinDoc) {
          const newSoldQty = (mrinDoc.soldQty || 0) + qty;
          const isSold = newSoldQty >= (mrinDoc.shopOrderQty || 0);

          await MRIN.findByIdAndUpdate(
            item.mrin,
            { soldQty: newSoldQty, isSold },
            { session }
          );
        }
      }
    }

    // =========================================================
    // STEP 5: PAYMENT UPDATE (OPTIONAL)
    // =========================================================
    if (status === 'PAID') {
      await InvoicePayment.deleteMany({ invoiceId }).session(session);

      const payment = new InvoicePayment({
        invoiceId,
        amount: updatedInvoice.TotalAmount,
        payment_method,
        received_on: payment_date ? new Date(payment_date) : new Date(),
        notes: payment_notes || 'Updated Payment',
        received_by: userId
      });

      await payment.save({ session });
    }

    await session.commitTransaction();
    session.endSession();

    res.status(200).json({
      message: 'Invoice updated successfully',
      data: updatedInvoice
    });

  } catch (err) {
    await session.abortTransaction();
    session.endSession();

    console.error('Update invoice error:', err);
    res.status(500).json({
      message: err.message || 'Error updating invoice'
    });
  }
};

const getInvoice = async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id)
      .populate('customerId', 'name email phone image billingAddress')
      .populate({
        path: 'billFrom',
        model: 'User',
        select: 'firstName lastName email phone profileImage address gstin'
      })
      .populate({
        path: 'items.productId',
        model: 'Product',
        select: 'supplier_part_number description'
      })

      .populate('saleOrder', 'saleOrderNumber saleOrderDate poNumber poDate')
      // .populate({
      //   path: 'items.mrin',
      //   model: 'MRIN',
      //   select: 'mrinNumber'
      // })
      .populate('billTo', 'name email phone billingAddress image gstin')
      .populate('bank', 'accountHoldername bankName branchName accountNumber IFSCCode')
      .populate('signatureId', 'signatureName signatureImage'); // Add signature population

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found'
      });
    }

    const baseUrl = `${req.protocol}://${req.get('host')}/`;

    // Customer details
    const customerDetails = invoice.customerId ? {
      id: invoice.customerId._id,
      name: invoice.customerId.name || '',
      email: invoice.customerId.email || null,
      phone: invoice.customerId.phone || null,
      image: invoice.customerId.image
        ? `${baseUrl}${invoice.customerId.image.replace(/\\/g, '/')}`
        : '',
      billingAddress: invoice.customerId.billingAddress || null
    } : null;

    // BillFrom details (from User model)
    const billFromDetails = invoice.billFrom ? {
      id: invoice.billFrom._id,
      name: `${invoice.billFrom.firstName || ''} ${invoice.billFrom.lastName || ''}`.trim(),
      email: invoice.billFrom.email || null,
      phone: invoice.billFrom.phone || null,
      address: invoice.billFrom.address || null,
      image: invoice.billFrom.profileImage
        ? `${baseUrl}${invoice.billFrom.profileImage.replace(/\\/g, '/')}`
        : ''
    } : null;

    // BillTo details
    const billToDetails = invoice.billTo ? {
      id: invoice.billTo._id,
      name: invoice.billTo.name || '',
      email: invoice.billTo.email || null,
      phone: invoice.billTo.phone || null,
      gstin: invoice.billTo.gstin || '',
      billingAddress: invoice.billTo.billingAddress || null,
      // image: invoice.billTo.image
      //   ? `${baseUrl}${invoice.billTo.image.replace(/\\/g, '/')}`
      //   : '',
      image: invoice.billTo.image
        ? getImageUrl(invoice.billTo.image)
        : '',
    } : null;

    // Bank details
    const bankDetails = invoice.bank ? {
      id: invoice.bank.id || '',
      accountHoldername: invoice.bank.accountHoldername || '',
      bankName: invoice.bank.bankName || '',
      branchName: invoice.bank.branchName || '',
      accountNumber: invoice.bank.accountNumber || '',
      IFSCCode: invoice.bank.IFSCCode || ''
    } : null;

    // Signature details
    let signatureDetails = null;
    if (invoice.sign_type === 'eSignature') {
      signatureDetails = {
        name: invoice.signatureName || null,
        image: invoice.signatureImage
          ? `${baseUrl}${invoice.signatureImage.replace(/\\/g, '/')}`
          : null
      };
    } else if (invoice.sign_type === 'digitalSignature' && invoice.signatureId) {
      signatureDetails = {
        id: invoice.signatureId._id || null,
        name: invoice.signatureId.signatureName || null,
        image: invoice.signatureId.signatureImage
          ? `${baseUrl}${invoice.signatureId.signatureImage.replace(/\\/g, '/')}`
          : null
      };
    }

    // Response object
    const responseData = {
      id: invoice._id,
      invoiceNumber: invoice.invoiceNumber,
      customer: customerDetails,
      invoiceDate: invoice.invoiceDate,
      saleOrder: invoice.saleOrder || null,
      dueDate: invoice.dueDate,
      referenceNo: invoice.referenceNo,
      status: invoice.status,
      payment_method: invoice.payment_method,
      taxableAmount: invoice.taxableAmount,
      totalDiscount: invoice.totalDiscount,
      vat: invoice.vat,
      TotalAmount: invoice.TotalAmount,
      roundOff: invoice.roundOff,
      isEligibleEWB: invoice.isEligibleEWB,
      items: invoice.items,
      itemsCount: invoice.items.length,
      billFrom: billFromDetails,
      billTo: billToDetails,
      bank: bankDetails,
      notes: invoice.notes,
      termsAndCondition: invoice.termsAndCondition,

      // ----------------------------
      // Recurring fields (new)
      // ----------------------------
      isRecurring: invoice.isRecurring,
      repeatEvery: invoice.isRecurring ? invoice.repeatEvery : null,
      customIntervalNumber: invoice.isRecurring ? invoice.customIntervalNumber : null,
      customIntervalType: invoice.isRecurring ? invoice.customIntervalType : null,
      startOn: invoice.isRecurring ? invoice.startOn : null,
      endsOn: invoice.isRecurring ? invoice.endsOn : null,
      neverExpire: invoice.isRecurring ? invoice.neverExpire : null,
      stopped: invoice.isRecurring ? invoice.stopped : null,
      nextRecurringDate: invoice.isRecurring ? invoice.nextRecurringDate : null,

      deliveryNote: invoice.deliveryNote,
      referenceNo: invoice.referenceNo,
      buyersOrderNo: invoice.buyersOrderNo,
      dispatchDocNo: invoice.dispatchDocNo,
      dispatchThrough: invoice.dispatchThrough,
      termsOfDelivery: invoice.termsOfDelivery,
      currencyId: invoice.currencyId,
      sign_type: invoice.sign_type,
      signature: signatureDetails,
      createdAt: invoice.createdAt,
      updatedAt: invoice.updatedAt
    };

    res.status(200).json({
      success: true,
      message: 'Invoice retrieved successfully',
      data: responseData
    });

  } catch (err) {
    console.error('Get invoice error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching invoice',
      error: err.message
    });
  }
};

const getAllInvoices = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      status,
      search = '',
      customerId,
      billTo,
      startDate,
      endDate,
      payment_method
    } = req.query;

    const userId = req.user._id;
    const skip = (page - 1) * limit;

    const query = {
      isDeleted: false,
      parentInvoice: null
    };

    if (status && ['DRAFT', 'SENT', 'PAID', 'OVERDUE', 'CANCELLED', 'REFUNDED', 'PARTIALLY_PAID'].includes(status)) {
      query.status = status;
    }

    if (customerId && mongoose.Types.ObjectId.isValid(customerId)) {
      query.customerId = customerId;
    }

    // Filter by the billed customer (customerId holds the creating user, not the customer)
    if (billTo && mongoose.Types.ObjectId.isValid(billTo)) {
      query.billTo = billTo;
    }

    if (payment_method) {
      query.payment_method = payment_method;
    }

    // Add date range filter
    if (startDate || endDate) {
      query.invoiceDate = {};

      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        query.invoiceDate.$gte = start;
      }

      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.invoiceDate.$lte = end;
      }
    }

    if (search) {
      const searchRegex = new RegExp(search, 'i');
      query.$or = [
        { invoiceNumber: searchRegex },
        { referenceNo: searchRegex },
        { 'items.name': searchRegex },
        { notes: searchRegex },
        { 'customerId.name': searchRegex }
      ];
    }

    const total = await Invoice.countDocuments(query);

    const invoices = await Invoice.find(query)
      .populate('customerId', 'name email phone image')
      .populate('billFrom', 'name email phone companyName')
      .populate('billTo', 'name email phone billingAddress image')
      .populate('bank', 'accountHoldername bankName branchName accountNumber IFSCCode')
      .populate('currencyId', 'name symbol')
      .populate('createdById', 'firstName lastName')
      .populate('updatedById', 'firstName lastName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit));

    // Get payments grouped by invoice
    const invoiceIds = invoices.map(inv => inv._id);
    const payments = await InvoicePayment.aggregate([
      { $match: { invoiceId: { $in: invoiceIds } } },
      {
        $group: {
          _id: "$invoiceId",
          totalPaid: { $sum: "$amount" },
          lastPaymentDate: { $max: "$received_on" }
        }
      }
    ]);

    // Map payments to invoice IDs for quick lookup
    const paymentMap = {};
    payments.forEach(p => {
      paymentMap[p._id.toString()] = {
        totalPaid: p.totalPaid,
        lastPaymentDate: p.lastPaymentDate
      };
    });

    // One E-Way Bill per invoice for the list view: prefer an ACTIVE bill
    // over cancelled history (status 'ACT' sorts before 'CNL' alphabetically,
    // so sorting by status asc then createdAt desc and taking $first per
    // invoiceId picks the active bill when one exists, else the most
    // recently cancelled one).
    const ewayBills = await EwayBill.aggregate([
      { $match: { invoiceId: { $in: invoiceIds } } },
      { $sort: { status: 1, createdAt: -1 } },
      {
        $group: {
          _id: '$invoiceId',
          ewayBillNumber: { $first: '$ewayBillNumber' },
          status: { $first: '$status' },
          validUpto: { $first: '$validUpto' }
        }
      }
    ]);

    const ewayBillMap = {};
    ewayBills.forEach(e => {
      ewayBillMap[e._id.toString()] = {
        ewayBillNumber: e.ewayBillNumber,
        status: e.status,
        validUpto: e.validUpto
      };
    });

    const lastInvoice = await Invoice.findOne()
      .sort({ invoiceNumber: -1 })
      .select('invoiceNumber');

    let nextInvoiceNumber = 'INV-000001';
    if (lastInvoice && lastInvoice.invoiceNumber) {
      const lastNumber = parseInt(lastInvoice.invoiceNumber.split('-')[1]);
      nextInvoiceNumber = `INV-${String(lastNumber + 1).padStart(6, '0')}`;
    }

    const baseUrl = `${req.protocol}://${req.get('host')}/`;

    const formattedInvoices = invoices.map((invoice) => {
      const formatDate = (date) => {
        if (!date) return null;
        const d = new Date(date);
        const day = d.getDate().toString().padStart(2, '0');
        const month = d.toLocaleString('default', { month: 'short' });
        const year = d.getFullYear();
        return `${day}, ${month} ${year}`;
      };

      // Current Details
      const currencyDetails = invoice.currencyId ? {
        id: invoice.currencyId._id,
        name: invoice.currencyId.name,
        symbol: invoice.currencyId.symbol
      } : null;

      const customerDetails = invoice.customerId ? {
        id: invoice.customerId._id,
        name: invoice.customerId.name || '',
        email: invoice.customerId.email || null,
        phone: invoice.customerId.phone || null,
        // image: invoice.customerId.image
        //   ? `${baseUrl}${invoice.customerId.image.replace(/\\/g, '/')}`
        //   : '',
        image: invoice.customerId.image
          ? getImageUrl(invoice.customerId.image)
          : ''
      } : null;

      const billFromDetails = invoice.billFrom ? {
        id: invoice.billFrom._id,
        name: invoice.billFrom.name || '',
        email: invoice.billFrom.email || null,
        phone: invoice.billFrom.phone || null,
        companyName: invoice.billFrom.companyName || null
      } : null;

      const billToDetails = invoice.billTo ? {
        id: invoice.billTo._id,
        name: invoice.billTo.name || '',
        email: invoice.billTo.email || null,
        phone: invoice.billTo.phone || null,
        billingAddress: invoice.billTo.billingAddress || null,
        // image: invoice.billTo.image
        //   ? `${baseUrl}${invoice.billTo.image.replace(/\\/g, '/')}`
        //   : '',
        image: invoice.billTo.image
          ? getImageUrl(invoice.billTo.image)
          : ''
      } : null;

      const bankDetails = invoice.bank ? {
        accountHoldername: invoice.bank.accountHoldername || '',
        bankName: invoice.bank.bankName || '',
        branchName: invoice.bank.branchName || '',
        accountNumber: invoice.bank.accountNumber || '',
        IFSCCode: invoice.bank.IFSCCode || ''
      } : null;

      const signatureImage = invoice.signatureImage
        ? `${baseUrl}${invoice.signatureImage.replace(/\\/g, '/')}`
        : null;

      const signatureDetails = invoice.sign_type === 'eSignature' ? {
        name: invoice.signatureName || null,
        image: signatureImage
      } : null;

      const formattedItems = invoice.items.map(item => ({
        id: item._id,
        productId: item.productId?._id || null,
        name: item.name || (item.productId?.name || ''),
        description: item.productId?.description || '',
        key: item.key || 0,
        quantity: item.quantity,
        units: item.units,
        unit: item.unit ? {
          id: item.unit._id,
          name: item.unit.name,
          symbol: item.unit.symbol
        } : null,
        rate: item.rate,
        discount: item.discount,
        tax: item.tax,
        taxInfo: item.taxInfo,
        amount: item.amount,
        discountType: item.discountType
      }));

      // Payment info
      const paymentInfo = paymentMap[invoice._id.toString()] || { totalPaid: 0, lastPaymentDate: null };

      return {
        id: invoice._id,
        invoiceNumber: invoice.invoiceNumber,
        customer: customerDetails,
        invoiceDate: formatDate(invoice.invoiceDate),
        dueDate: formatDate(invoice.dueDate),
        referenceNo: invoice.referenceNo,
        status: invoice.statusFlag,
        payment_method: invoice.payment_method,
        taxableAmount: invoice.taxableAmount,
        totalDiscount: invoice.totalDiscount,
        vat: invoice.vat,
        TotalAmount: invoice.TotalAmount,
        roundOff: invoice.roundOff,
        isEligibleEWB: invoice.isEligibleEWB,
        ewayBill: ewayBillMap[invoice._id.toString()] || null,
        totalPaid: paymentInfo.totalPaid,
        remainingBalance: invoice.TotalAmount - paymentInfo.totalPaid,
        lastPaymentDate: formatDate(paymentInfo.lastPaymentDate),
        items: formattedItems,
        itemsCount: invoice.items.length,
        billFrom: billFromDetails,
        billTo: billToDetails,
        bank: bankDetails,
        notes: invoice.notes,
        termsAndCondition: invoice.termsAndCondition,
        isRecurring: invoice.isRecurring,
        recurring: invoice.isRecurring ? invoice.recurring : null,
        recurringDuration: invoice.isRecurring ? invoice.recurringDuration : null,
        sign_type: invoice.sign_type,
        signature: signatureDetails,
        currency: currencyDetails,
        createdBy: invoice.createdById ? {
          id: invoice.createdById._id,
          name: `${invoice.createdById.firstName || ''} ${invoice.createdById.lastName || ''}`.trim()
        } : null,
        updatedBy: invoice.updatedById ? {
          id: invoice.updatedById._id,
          name: `${invoice.updatedById.firstName || ''} ${invoice.updatedById.lastName || ''}`.trim()
        } : null,
        createdAt: formatDate(invoice.createdAt),
        updatedAt: formatDate(invoice.updatedAt)
      };
    });

    res.status(200).json({
      success: true,
      message: 'Invoices retrieved successfully',
      data: {
        invoices: formattedInvoices,
        nextInvoiceNumber,
        pagination: {
          total,
          page: Number(page),
          limit: Number(limit),
          totalPages: Math.ceil(total / limit)
        }
      }
    });

  } catch (err) {
    console.error('List invoices error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching invoices',
      error: err.message
    });
  }
};

const getNextInvoiceNumber = async (req, res) => {
  try {
    // 1. Fetch general settings
    const [invoicePrefixSetting, invoiceNumberTypeSetting] = await Promise.all([
      GeneralSetting.findOne({ key: 'invoicePrefix' }).lean(),
      GeneralSetting.findOne({ key: 'invoiceNumberType' }).lean()
    ]);

    const invoicePrefix =
      invoicePrefixSetting?.value && typeof invoicePrefixSetting.value === 'string'
        ? invoicePrefixSetting.value
        : 'INV_';

    const invoiceNumberType =
      invoiceNumberTypeSetting?.value && typeof invoiceNumberTypeSetting.value === 'string'
        ? invoiceNumberTypeSetting.value
        : 'auto';

    let nextInvoiceNumber = null;


    const lastInvoice = await Invoice.findOne({})
      .sort({ createdAt: -1 })
      .select('invoiceNumber')
      .lean();

    let lastNumber = 0;

    if (lastInvoice?.invoiceNumber) {
      // Extract number from last invoice, e.g., INV-000123 → 123
      const match = lastInvoice.invoiceNumber.match(/\d+$/);
      if (match) {
        lastNumber = parseInt(match[0], 10);
      }
    }

    const nextNumber = lastNumber + 1;
    nextInvoiceNumber = `${invoicePrefix}${String(nextNumber).padStart(6, '0')}`;


    return res.status(200).json({
      success: true,
      message: 'Next invoice number fetched successfully',
      data: {
        invoicePrefix,
        invoiceNumberType,
        nextInvoiceNumber
      }
    });
  } catch (err) {
    console.error('Error fetching next invoice number:', err);
    return res.status(500).json({
      success: false,
      message: 'Error fetching next invoice number',
      error: err.message
    });
  }
};

const getChildInvoices = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      status,
      search = '',
      customerId,
      startDate,
      endDate,
      payment_method
    } = req.query;

    const userId = req.user._id;
    const skip = (page - 1) * limit;

    const query = {
      isDeleted: false,
      parentInvoice: { $ne: null }
    };

    if (status && ['DRAFT', 'SENT', 'PAID', 'OVERDUE', 'CANCELLED', 'REFUNDED', 'PARTIALLY_PAID'].includes(status)) {
      query.status = status;
    }

    if (customerId && mongoose.Types.ObjectId.isValid(customerId)) {
      query.customerId = customerId;
    }

    if (payment_method) {
      query.payment_method = payment_method;
    }

    if (startDate || endDate) {
      query.invoiceDate = {};
      if (startDate) query.invoiceDate.$gte = new Date(startDate);
      if (endDate) query.invoiceDate.$lte = new Date(endDate);
    }

    if (search) {
      const searchRegex = new RegExp(search, 'i');
      query.$or = [
        { invoiceNumber: searchRegex },
        { referenceNo: searchRegex },
        { 'items.name': searchRegex },
        { notes: searchRegex },
        { 'customerId.name': searchRegex }
      ];
    }

    const total = await Invoice.countDocuments(query);

    const invoices = await Invoice.find(query)
      .populate('customerId', 'name email phone image')
      .populate('billFrom', 'name email phone companyName')
      .populate('billTo', 'name email phone billingAddress image')
      .populate('bank', 'accountHoldername bankName branchName accountNumber IFSCCode')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit));

    // Get payments grouped by invoice
    const invoiceIds = invoices.map(inv => inv._id);
    const payments = await InvoicePayment.aggregate([
      { $match: { invoiceId: { $in: invoiceIds } } },
      {
        $group: {
          _id: "$invoiceId",
          totalPaid: { $sum: "$amount" },
          lastPaymentDate: { $max: "$received_on" }
        }
      }
    ]);

    // Map payments to invoice IDs for quick lookup
    const paymentMap = {};
    payments.forEach(p => {
      paymentMap[p._id.toString()] = {
        totalPaid: p.totalPaid,
        lastPaymentDate: p.lastPaymentDate
      };
    });

    const lastInvoice = await Invoice.findOne()
      .sort({ invoiceNumber: -1 })
      .select('invoiceNumber');

    let nextInvoiceNumber = 'INV-000001';
    if (lastInvoice && lastInvoice.invoiceNumber) {
      const lastNumber = parseInt(lastInvoice.invoiceNumber.split('-')[1]);
      nextInvoiceNumber = `INV-${String(lastNumber + 1).padStart(6, '0')}`;
    }

    const baseUrl = `${req.protocol}://${req.get('host')}/`;

    const formattedInvoices = invoices.map((invoice) => {
      const formatDate = (date) => {
        if (!date) return null;
        const d = new Date(date);
        const day = d.getDate().toString().padStart(2, '0');
        const month = d.toLocaleString('default', { month: 'short' });
        const year = d.getFullYear();
        return `${day}, ${month} ${year}`;
      };

      const customerDetails = invoice.customerId ? {
        id: invoice.customerId._id,
        name: invoice.customerId.name || '',
        email: invoice.customerId.email || null,
        phone: invoice.customerId.phone || null,
        image: invoice.customerId.image
          ? `${baseUrl}${invoice.customerId.image.replace(/\\/g, '/')}`
          : ''
      } : null;

      const billFromDetails = invoice.billFrom ? {
        id: invoice.billFrom._id,
        name: invoice.billFrom.name || '',
        email: invoice.billFrom.email || null,
        phone: invoice.billFrom.phone || null,
        companyName: invoice.billFrom.companyName || null
      } : null;

      const billToDetails = invoice.billTo ? {
        id: invoice.billTo._id,
        name: invoice.billTo.name || '',
        email: invoice.billTo.email || null,
        phone: invoice.billTo.phone || null,
        billingAddress: invoice.billTo.billingAddress || null,
        image: invoice.billTo.image
          ? `${baseUrl}${invoice.billTo.image.replace(/\\/g, '/')}`
          : ''
      } : null;

      const bankDetails = invoice.bank ? {
        accountHoldername: invoice.bank.accountHoldername || '',
        bankName: invoice.bank.bankName || '',
        branchName: invoice.bank.branchName || '',
        accountNumber: invoice.bank.accountNumber || '',
        IFSCCode: invoice.bank.IFSCCode || ''
      } : null;

      const signatureImage = invoice.signatureImage
        ? `${baseUrl}${invoice.signatureImage.replace(/\\/g, '/')}`
        : null;

      const signatureDetails = invoice.sign_type === 'eSignature' ? {
        name: invoice.signatureName || null,
        image: signatureImage
      } : null;

      const formattedItems = invoice.items.map(item => ({
        id: item._id,
        productId: item.productId?._id || null,
        name: item.name || (item.productId?.name || ''),
        description: item.productId?.description || '',
        key: item.key || 0,
        quantity: item.quantity,
        units: item.units,
        unit: item.unit ? {
          id: item.unit._id,
          name: item.unit.name,
          symbol: item.unit.symbol
        } : null,
        rate: item.rate,
        discount: item.discount,
        tax: item.tax,
        taxInfo: item.taxInfo,
        amount: item.amount,
        discountType: item.discountType
      }));

      // Payment info
      const paymentInfo = paymentMap[invoice._id.toString()] || { totalPaid: 0, lastPaymentDate: null };

      return {
        id: invoice._id,
        invoiceNumber: invoice.invoiceNumber,
        customer: customerDetails,
        invoiceDate: formatDate(invoice.invoiceDate),
        dueDate: formatDate(invoice.dueDate),
        referenceNo: invoice.referenceNo,
        status: invoice.status,
        payment_method: invoice.payment_method,
        taxableAmount: invoice.taxableAmount,
        totalDiscount: invoice.totalDiscount,
        vat: invoice.vat,
        TotalAmount: invoice.TotalAmount,
        roundOff: invoice.roundOff,
        totalPaid: paymentInfo.totalPaid,
        remainingBalance: invoice.TotalAmount - paymentInfo.totalPaid,
        lastPaymentDate: formatDate(paymentInfo.lastPaymentDate),
        items: formattedItems,
        itemsCount: invoice.items.length,
        billFrom: billFromDetails,
        billTo: billToDetails,
        bank: bankDetails,
        notes: invoice.notes,
        termsAndCondition: invoice.termsAndCondition,
        isRecurring: invoice.isRecurring,
        recurring: invoice.isRecurring ? invoice.recurring : null,
        recurringDuration: invoice.isRecurring ? invoice.recurringDuration : null,
        sign_type: invoice.sign_type,
        signature: signatureDetails,
        createdAt: formatDate(invoice.createdAt),
        updatedAt: formatDate(invoice.updatedAt)
      };
    });

    res.status(200).json({
      success: true,
      message: 'Invoices retrieved successfully',
      data: {
        invoices: formattedInvoices,
        nextInvoiceNumber,
        pagination: {
          total,
          page: Number(page),
          limit: Number(limit),
          totalPages: Math.ceil(total / limit)
        }
      }
    });

  } catch (err) {
    console.error('List invoices error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching invoices',
      error: err.message
    });
  }
};

const listInvoicesMinimal = async (req, res) => {
  try {
    const { search = '' } = req.body;
    const userId = req.user;

    // Get all invoice IDs that already have credit notes
    const creditNoteInvoices = await CreditNote.find({ isDeleted: false })
      .distinct('invoiceId');

    // Build base query
    const query = {
      isDeleted: false,
      _id: { $nin: creditNoteInvoices } // Exclude invoices in credit notes
    };

    // Add search filter if search term exists
    if (search) {
      query.$or = [
        { invoiceNumber: { $regex: search, $options: 'i' } },
        { referenceNo: { $regex: search, $options: 'i' } },
        { 'customerId.name': { $regex: search, $options: 'i' } }
      ];
    }

    // Fetch invoices (limit to last 20 if no search)
    const invoices = await Invoice.find(query)
      .select('_id invoiceNumber referenceNo invoiceDate status TotalAmount customerId')
      .populate('customerId', 'name') // Minimal customer info
      .sort({ createdAt: -1 })
      .limit(search ? 0 : 20);

    // Get payment info for these invoices
    const paymentDetails = await InvoicePayment.aggregate([
      { $match: { invoiceId: { $in: invoices.map(i => i._id) } } },
      {
        $group: {
          _id: "$invoiceId",
          totalPaid: { $sum: "$amount" }
        }
      }
    ]);

    // Create a quick lookup map for payments
    const paymentMap = paymentDetails.reduce((map, p) => {
      map[p._id.toString()] = p.totalPaid;
      return map;
    }, {});

    // Format response
    const formattedInvoices = invoices.map(invoice => {
      const totalPaid = paymentMap[invoice._id.toString()] || 0;
      return {
        id: invoice._id,
        invoiceNumber: invoice.invoiceNumber,
        referenceNo: invoice.referenceNo,
        invoiceDate: invoice.invoiceDate,
        status: invoice.status,
        totalAmount: invoice.TotalAmount,
        customer: invoice.customerId
          ? { id: invoice.customerId._id, name: invoice.customerId.name }
          : null,
        payment: {
          totalPaid,
          remaining: invoice.TotalAmount - totalPaid
        }
      };
    });

    res.status(200).json({
      success: true,
      message: search
        ? 'Search results for invoices without credit notes retrieved successfully'
        : 'Last 20 invoices without credit notes retrieved successfully',
      data: formattedInvoices,
      meta: {
        count: invoices.length,
        isSearchResult: !!search
      }
    });
  } catch (err) {
    console.error('List minimal invoices error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching invoices',
      error: err.message
    });
  }
};

const listInvoicesMinimalWithoutChallan = async (req, res) => {
  try {
    const { search = '' } = req.body;
    const userId = req.user;

    const creditNoteInvoices = await CreditNote.find({ isDeleted: false })
      .distinct('invoiceId');

    const challanInvoices = await DeliveryChallan.find({ isDeleted: false })
      .distinct('invoiceId');

    const excludedInvoiceIds = [...challanInvoices];

    // Base query
    const query = {
      isDeleted: false,
      _id: { $nin: excludedInvoiceIds }
    };

    if (search) {
      query.$or = [
        { invoiceNumber: { $regex: search, $options: 'i' } },
        { referenceNo: { $regex: search, $options: 'i' } },
        { 'customerId.name': { $regex: search, $options: 'i' } }
      ];
    }

    const invoices = await Invoice.find(query)
      .select('_id invoiceNumber referenceNo invoiceDate status TotalAmount customerId')
      .populate('customerId', 'name')
      .sort({ createdAt: -1 })
      .limit(search ? 0 : 20);

    const paymentDetails = await InvoicePayment.aggregate([
      { $match: { invoiceId: { $in: invoices.map(i => i._id) } } },
      {
        $group: {
          _id: "$invoiceId",
          totalPaid: { $sum: "$amount" }
        }
      }
    ]);

    const paymentMap = paymentDetails.reduce((map, p) => {
      map[p._id.toString()] = p.totalPaid;
      return map;
    }, {});

    const formattedInvoices = invoices.map(invoice => {
      const totalPaid = paymentMap[invoice._id.toString()] || 0;
      return {
        id: invoice._id,
        invoiceNumber: invoice.invoiceNumber,
        referenceNo: invoice.referenceNo,
        invoiceDate: invoice.invoiceDate,
        status: invoice.status,
        totalAmount: invoice.TotalAmount,
        customer: invoice.customerId
          ? { id: invoice.customerId._id, name: invoice.customerId.name }
          : null,
        payment: {
          totalPaid,
          remaining: invoice.TotalAmount - totalPaid
        }
      };
    });

    res.status(200).json({
      success: true,
      message: search
        ? 'Search results for invoices without credit notes and challans retrieved successfully'
        : 'Last 20 invoices without credit notes and challans retrieved successfully',
      data: formattedInvoices,
      meta: {
        count: invoices.length,
        isSearchResult: !!search
      }
    });

  } catch (err) {
    console.error('List invoices without challans error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching invoices without challans',
      error: err.message
    });
  }
};

// const getInvoicePaymentDetails = async (req, res) => {
//   try {
//     const { id } = req.params;

//     if (!mongoose.Types.ObjectId.isValid(id)) {
//       return res.status(400).json({
//         success: false,
//         message: 'Invalid Invoice ID format'
//       });
//     }

//     const [invoice, paymentModes] = await Promise.all([
//       Invoice.findOne({
//         _id: id,
//         isDeleted: false
//       })
//         .select('_id invoiceNumber referenceNo invoiceDate status TotalAmount customerId')
//         .populate('customerId', 'name email phone') // Minimal customer info
//         .populate('currencyId', 'name symbol amount'),

//       PaymentMode.find({ status: true }).select('name slug status')
//     ]);

//     if (!invoice) {
//       return res.status(404).json({
//         success: false,
//         message: 'Invoice not found or has been deleted'
//       });
//     }

//     const paymentDetails = await InvoicePayment.aggregate([
//       { $match: { invoiceId: new mongoose.Types.ObjectId(id) } },
//       {
//         $group: {
//           _id: "$invoiceId",
//           totalPaid: { $sum: "$amount" },
//           paymentCount: { $sum: 1 }
//         }
//       }
//     ]);

//     const totalPaid = paymentDetails.length > 0 ? paymentDetails[0].totalPaid : 0;
//     const paymentCount = paymentDetails.length > 0 ? paymentDetails[0].paymentCount : 0;

//     // Format date
//     const formatDate = (date) => {
//       if (!date) return null;
//       const d = new Date(date);
//       const day = d.getDate().toString().padStart(2, '0');
//       const month = d.toLocaleString('default', { month: 'short' });
//       const year = d.getFullYear();
//       return `${day}, ${month} ${year}`;
//     };

//     const paymentMethods = paymentModes.map(mode => ({
//       id: mode._id,
//       name: mode.name,
//       slug: mode.slug,
//       status: mode.status
//     }));

//     // Current Details
//     const currencyDetails = invoice.currencyId ? {
//       id: invoice.currencyId._id,
//       name: invoice.currencyId.name,
//       symbol: invoice.currencyId.symbol,
//       amount: invoice.currencyId.amount,
//     } : null;

//     // Format response
//     const response = {
//       id: invoice._id,
//       invoiceNumber: invoice.invoiceNumber,
//       referenceNo: invoice.referenceNo,
//       invoiceDate: invoice.invoiceDate,
//       status: invoice.status,
//       totalAmount: invoice.TotalAmount,
//       customer: invoice.customerId ? {
//         id: invoice.customerId._id,
//         name: invoice.customerId.name,
//         email: invoice.customerId.email || null,
//         phone: invoice.customerId.phone || null
//       } : null,
//       currency: currencyDetails,
//       payment: {
//         totalPaid,
//         remaining: round4(invoice.TotalAmount - totalPaid),
//         paymentCount,
//         isFullyPaid: totalPaid >= invoice.TotalAmount,
//         isPartiallyPaid: totalPaid > 0 && totalPaid < invoice.TotalAmount
//       },
//       paymentMethods: paymentMethods
//     };

//     res.status(200).json({
//       success: true,
//       message: 'Invoice minimal details retrieved successfully',
//       data: response,
//       // Add payment modes as a separate array in the response
//       paymentModes: paymentModes.map(mode => ({
//         id: mode._id,
//         name: mode.name,
//         slug: mode.slug,
//         status: mode.status
//       }))
//     });

//   } catch (err) {
//     console.error('Get invoice minimal error:', err);
//     res.status(500).json({
//       success: false,
//       message: 'Error fetching invoice details',
//       error: err.message
//     });
//   }
// };

const getInvoicePaymentDetailsWithVoucher = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid Invoice ID format'
      });
    }

    const invoice = await Invoice.findOne({
      _id: id,
      isDeleted: false
    })
      .populate('billTo', 'name code email phone image voucherBalance voucherHistory')
      .populate('currencyId', 'name symbol amount')
      .populate('billFrom', 'name email phone');

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found or has been deleted'
      });
    }

    // console.log('Invoice after populate:', JSON.stringify(invoice, null, 2));

    const paymentModes = await PaymentMode.find({ status: true }).select('name slug status');

    const paymentDetails = await InvoicePayment.aggregate([
      { $match: { invoiceId: new mongoose.Types.ObjectId(id) } },
      {
        $group: {
          _id: "$invoiceId",
          totalPaid: { $sum: "$amount" },
          paymentCount: { $sum: 1 }
        }
      }
    ]);

    const totalPaid = paymentDetails.length > 0 ? paymentDetails[0].totalPaid : 0;
    const paymentCount = paymentDetails.length > 0 ? paymentDetails[0].paymentCount : 0;

    let customerDetails = null;
    let voucherBalance = 0;

    if (invoice.billTo) {
      const customer = invoice.billTo;
      voucherBalance = round4(customer.voucherBalance || 0);
      customerDetails = {
        id: customer._id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
        image: customer.image,
        voucherBalance: voucherBalance
      };
    } else {
      console.log('No billTo found on invoice');
    }

    const response = {
      id: invoice._id,
      invoiceNumber: invoice.invoiceNumber,
      referenceNo: invoice.referenceNo,
      invoiceDate: invoice.invoiceDate,
      status: invoice.status,
      totalAmount: invoice.TotalAmount,
      customer: customerDetails,
      voucherBalance: voucherBalance,
      currency: invoice.currencyId ? {
        id: invoice.currencyId._id,
        name: invoice.currencyId.name,
        symbol: invoice.currencyId.symbol,
        amount: invoice.currencyId.amount,
      } : null,
      payment: {
        totalPaid: round4(totalPaid),
        remaining: round4(invoice.TotalAmount - totalPaid),
        paymentCount,
        isFullyPaid: totalPaid >= invoice.TotalAmount,
        isPartiallyPaid: totalPaid > 0 && totalPaid < invoice.TotalAmount
      },
      paymentMethods: paymentModes.map(mode => ({
        id: mode._id,
        name: mode.name,
        slug: mode.slug,
        status: mode.status
      }))
    };

    res.status(200).json({
      success: true,
      message: 'Invoice details with voucher retrieved successfully',
      data: response
    });
  } catch (err) {
    console.error('Get invoice payment details with voucher error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching invoice details',
      error: err.message
    });
  }
};

const deleteInvoice = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const {id} = req.params;
    // console.log('Starting transaction for deleting invoice...', id);

    const invoice = await Invoice.findById(id).session(session);

    if (!invoice) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    // Revert FinalGoodLog availableQty
    for (const item of invoice.items) {
      if (item.usedLogs?.length) {
        for (const log of item.usedLogs) {
          await FinalGoodLog.updateOne(
            { _id: log.logId },
            { $inc: { availableQty: log.qtyUsed } },
            { session }
          );
        }
      }

      // Revert FinalGood.quantity (mirror the deduction in STEP 2)
      const productId = item.productId || item.id;
      if (productId && mongoose.Types.ObjectId.isValid(productId)) {
        const finalGood = await FinalGood.findOne({
          productId: new mongoose.Types.ObjectId(productId),
          isDeleted: false
        }).session(session);

        if (finalGood) {
          const previousQty = finalGood.quantity;
          finalGood.quantity += Number(item.qty);

          finalGood.stock_history.push({
            unitId: item.unit || null,
            quantity: previousQty,
            notes: `Stock restored due to Invoice #${invoice.referenceNo || invoice._id} deletion`,
            type: 'stock_in',
            adjustment: Number(item.qty),
            referenceId: invoice._id,
            referenceType: 'invoice',
            createdBy: req.user
          });

          await finalGood.save({ session });
        }
      }

      // Revert MRIN soldQty / isSold
      if (item.mrin) {
        const mrinDoc = await MRIN.findById(item.mrin).session(session);
        if (mrinDoc) {
          const newSoldQty = Math.max(0, Number(mrinDoc.soldQty) - Number(item.qty));
          await MRIN.findByIdAndUpdate(
            item.mrin,
            { $set: { soldQty: newSoldQty, isSold: newSoldQty >= (mrinDoc.shopOrderQty || 0) } },
            { session }
          );
        }
      }

      // Revert regular Inventory (mirror STEP 1 — only if it was actually deducted there)
      const invProductId = item.productId || item.id;
      if (invProductId && mongoose.Types.ObjectId.isValid(invProductId)) {
        const inventory = await Inventory.findOne({
          productId: new mongoose.Types.ObjectId(invProductId),
          isDeleted: false
        }).session(session);

        if (inventory) {
          inventory.quantity += Number(item.qty);
          inventory.inventory_history.push({
            unitId: item.unit || null,
            quantity: inventory.quantity - Number(item.qty),
            notes: `Stock restored due to Invoice #${invoice.referenceNo || invoice._id} deletion`,
            type: 'stock_in',
            adjustment: Number(item.qty),
            referenceId: invoice._id,
            referenceType: 'invoice',
            createdBy: req.user
          });
          await inventory.save({ session });
        }
      }
    }

    invoice.isDeleted = true; // soft delete, consistent with your schema's isDeleted field
    await invoice.save({ session });

    await session.commitTransaction();
    session.endSession();

    res.status(200).json({ success: true, message: 'Invoice deleted and stock reverted' });
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    console.error('Delete invoice error:', err);
    res.status(500).json({ success: false, message: 'Error deleting invoice', error: err.message });
  }
};

const convertQuotationToInvoice = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { quotationId } = req.params; // passed in URL
    const userId = req.user;
    // 1. Get quotation
    const quotation = await Quotation.findById(quotationId).session(session);
    if (!quotation) {
      throw new Error('Quotation not found');
    }

    // 2. Check if already converted
    if (quotation.invoiceId) {
      throw new Error('Quotation already converted to invoice');
    }

    // 3. Create invoice from quotation data
    const invoice = new Invoice({
      customerId: quotation.customerId || userId,
      invoiceDate: new Date(),
      dueDate: quotation.expiryDate,
      referenceNo: quotation.referenceNo,
      items: quotation.items,
      status: 'DRAFT',
      taxableAmount: quotation.taxableAmount,
      TotalAmount: quotation.TotalAmount,
      vat: quotation.vat,
      totalDiscount: quotation.totalDiscount,
      roundOff: quotation.roundOff,
      bank: quotation.bank,
      notes: quotation.notes,
      termsAndCondition: quotation.termsAndCondition,
      sign_type: quotation.sign_type || 'none',
      signatureName: quotation.sign_type === 'eSignature' ? quotation.signatureName : null,
      signatureImage: quotation.signatureImage || null,
      signatureId: quotation.sign_type === 'digitalSignature' ? quotation.savedSignatureId : null,
      billFrom: quotation.billFrom,
      billTo: quotation.billTo,
      userId: quotation.userId,
      // store the quotation id in the invoice
      quotationId: quotation._id
    });

    await invoice.save({ session });

    // 4. Save invoiceId in quotation
    quotation.invoiceId = invoice._id;
    await quotation.save({ session });

    // 5. Commit transaction
    await session.commitTransaction();
    session.endSession();

    res.status(201).json({
      message: 'Quotation converted to invoice successfully',
      data: invoice
    });

  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    res.status(500).json({
      message: 'Error converting quotation to invoice',
      error: err.message
    });
  }
};

const recordInvoicePayment = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { amount, payment_method, received_on, payValue, invoiceId, notes, bankId } = req.body;

    if (!amount || amount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed.',
        errors: { amount: 'Invalid payment amount.' }
      });
    }

    // Find invoice
    const invoice = await Invoice.findById(invoiceId).session(session);
    if (!invoice) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed.',
        errors: { invoiceId: 'Invoice not found.' }
      });
    }

    if (invoice.status === 'PAID') {
      return res.status(400).json({
        success: false,
        message: 'Validation failed.',
        errors: { invoiceId: 'Invoice is already fully paid.' }
      });
    }

    // Total already paid (including any voucher payments)
    const totalPaidResult = await InvoicePayment.aggregate([
      { $match: { invoiceId: new mongoose.Types.ObjectId(invoiceId) } },
      { $group: { _id: null, total: { $sum: "$amount" } } }
    ]).session(session);

    const alreadyPaid = totalPaidResult.length > 0 ? totalPaidResult[0].total : 0;
    const remainingBalance = round4(invoice.TotalAmount) - round4(alreadyPaid);

    // Check if the payment amount doesn't exceed remaining balance
    if (round4(amount) > round4(remainingBalance)) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed.',
        errors: { amount: `Payment exceeds remaining balance. Remaining: ${remainingBalance}` }
      });
    }

    // Find bank account (skip if payment is voucher, but voucher payments are handled separately)
    const bank = await BankDetail.findById(bankId).session(session);
    if (!bank) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed.',
        errors: { bankId: 'Bank account not found.' }
      });
    }

    // Find payment mode
    const paymentModeDoc = await PaymentMode.findById(payment_method).session(session);
    if (!paymentModeDoc) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed.',
        errors: { payment_method: 'Payment mode not found.' }
      });
    }

    // Determine transaction type
    const transactionType = paymentModeDoc.slug?.toLowerCase() === 'cash'
      ? 'DEPOSIT'
      : 'TRANSFER_IN';

    // Update bank balance
    const balanceBefore = bank.currentBalance || 0;
    const newBalance = parseFloat(balanceBefore.toString()) + parseFloat(payValue);
    bank.currentBalance = newBalance;
    bank.asOnDate = new Date();
    await bank.save({ session });

    // Generate paymentId
    const paymentId = await generateDocId("CPAY", session);

    const payment = new InvoicePayment({
      paymentId,
      invoiceId,
      amount,
      payment_method: paymentModeDoc._id,
      payValue,
      received_on: new Date(received_on),
      notes: notes || '',
      received_by: req.user || null,
      bankId
    });

    await payment.save({ session });

    const bankTransaction = new BankTransaction({
      bankAccountId: bank._id,
      transactionDate: new Date(received_on),
      type: transactionType,
      amount: payValue,
      balanceBefore,
      balanceAfter: newBalance,
      paymentModeId: paymentModeDoc._id,
      remarks: notes || `Invoice Payment - ${invoice.invoiceNumber || invoice._id}`,
      relatedType: 'INVOICE_PAYMENT',
      relatedId: payment._id
    });

    await bankTransaction.save({ session });

    // Recalculate total paid including all payments
    const updatedTotalPaidResult = await InvoicePayment.aggregate([
      { $match: { invoiceId: new mongoose.Types.ObjectId(invoiceId) } },
      { $group: { _id: null, total: { $sum: "$amount" } } }
    ]).session(session);

    const newTotalPaid = updatedTotalPaidResult.length > 0 ? updatedTotalPaidResult[0].total : 0;

    // Update invoice status
    if (newTotalPaid >= invoice.TotalAmount) {
      invoice.status = 'PAID';
    } else if (newTotalPaid > 0) {
      invoice.status = 'PARTIALLY_PAID';
    }
    await invoice.save({ session });

    await session.commitTransaction();
    session.endSession();

    res.status(201).json({
      success: true,
      message: 'Payment recorded successfully',
      data: {
        payment,
        bank_transaction: bankTransaction,
        invoice_status: invoice.status,
        total_paid: round4(newTotalPaid),
        remaining_balance: round4(invoice.TotalAmount - newTotalPaid)
      }
    });

  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    res.status(500).json({
      success: false,
      message: 'Error recording payment',
      error: err.message
    });
  }
};

const getSaleOrders = async (req, res) => {
  try {
    const { search = '' } = req.query;

    const query = {
      isDeleted: false,
      // status: 'CONFIRMED'
    };

    if (search) {
      query.$or = [
        { saleOrderNumber: { $regex: search, $options: 'i' } },
        // {referenceNo: {$regex: search, $options: 'i'}},
        // {'customerId.name': {$regex: search, $options: 'i'}}
      ];
    }
    // console.log('Sale order query:', query);

    const saleOrders = await saleOrder.find(query)
      .select('_id saleOrderNumber  billFrom  billTo saleOrderDate poNumber poDate shippingTo items subTotal totalTax totalDiscount grandTotal taxableAmount taxBreakdown taxableAmount')
      .populate('billFrom', 'name email phone companyName')
      .populate('billTo', 'name email phone billingAddress image')
      // .populate('customerId', 'name')
      .sort({ createdAt: -1 })
      .limit(20);

    res.status(200).json({
      success: true,
      message: 'Sale orders retrieved successfully',
      data: saleOrders.map(order => ({
        id: order._id,
        saleOrderNumber: order.saleOrderNumber,
        saleOrderDate: order.saleOrderDate,
        poNumber: order.poNumber,
        poDate: order.poDate,
        status: order.status,
        billTo: order.billTo
          ? {
            id: order.billTo._id,
            name: order.billTo.name,
            email: order.billTo.email,
            phone: order.billTo.phone,
            billingAddress: order.billTo.billingAddress,
            image: getImageUrl(order.billTo.image)
          }
          : null,
        billFrom: order.billFrom,
        items: order.items,
        subTotal: order.subTotal,
        totalTax: order.totalTax,
        totalDiscount: order.totalDiscount,
        grandTotal: order.grandTotal,
        taxableAmount: order.taxableAmount,
        taxBreakdown: order.taxBreakdown,
        totalAmount: order.TotalAmount,
        // customer: order.customerId ? {id: order.customerId._id, name: order.customerId.name} : null
      }))
    });
  }
  catch (err) {
    console.error('Get sale orders error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching sale orders',
      error: err.message
    });
  }
};

const getMrinDetailsForInvoice = async (req, res) => {
  try {
    const { id } = req.params;
    const query = {
      // isDeleted: false,
      // status: 'APPROVED'
    };

    // if (search) {
    //   query.$or = [
    //     {mrinNumber: {$regex: search, $options: 'i'}},
    //     {'supplierId.name': {$regex: search, $options: 'i'}}
    //   ];
    // }
    const saleOrderData = await SaleOrder.findById(id).select('poNumber poDate')

    const mrins = await MRIN.find({ saleOrderId: id, isSold: false, testingFlow: 'completed' })
      .select('_id mrinNumber shopOrderQty finalGood')
      .populate('finalGood', 'name code')
      // .populate('finalGood', 'name code unit hsn_number selling_price')
      .sort({ createdAt: -1 })
      .limit(20);

    res.status(200).json({
      success: true,
      message: 'MRIN details retrieved successfully',
      data: mrins.map(mrin => ({
        id: mrin._id,
        mrinNumber: mrin.mrinNumber,
        shopOrderQty: mrin.shopOrderQty,
        finalGood: mrin.finalGood,

      })),
      poNumber: saleOrderData.poNumber,
      poDate: saleOrderData.poDate
    });
  } catch (err) {
    console.error('Get MRIN details error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching MRIN details',
      error: err.message
    });
  }
};

const downloadInvoiceReport = async (req, res) => {
  try {
    const {
      status,
      search = '',
      customerId,
      billTo,
      startDate,
      endDate,
      payment_method
    } = req.query;

    // Build query
    const query = {
      isDeleted: false,
      parentInvoice: null
    };

    // Add status filter
    if (status && ['DRAFT', 'SENT', 'PAID', 'OVERDUE', 'CANCELLED', 'REFUNDED', 'PARTIALLY_PAID'].includes(status)) {
      query.status = status;
    }

    // Add customer filter
    if (customerId && mongoose.Types.ObjectId.isValid(customerId)) {
      query.customerId = customerId;
    }

    // Filter by the billed customer (customerId holds the creating user, not the customer)
    if (billTo && mongoose.Types.ObjectId.isValid(billTo)) {
      query.billTo = billTo;
    }

    // Add payment method filter
    if (payment_method) {
      query.payment_method = payment_method;
    }

    // Add date range filter
    if (startDate || endDate) {
      query.invoiceDate = {};

      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        query.invoiceDate.$gte = start;
      }

      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.invoiceDate.$lte = end;
      }
    }

    // Add search filter
    // if (search) {
    //   const searchRegex = new RegExp(search, 'i');
    //   query.$or = [
    //     { invoiceNumber: searchRegex },
    //     { referenceNo: searchRegex },
    //     { 'items.name': searchRegex },
    //     { notes: searchRegex }
    //   ];
    // }

    // Get ALL invoices without pagination
    const invoices = await Invoice.find(query)
      .populate('customerId', 'name email phone image')
      .populate('billFrom', 'name email phone companyName')
      .populate('billTo', 'name email phone billingAddress image')
      .populate('bank', 'accountHoldername bankName branchName accountNumber IFSCCode')
      .populate('currencyId', 'name symbol')
      .populate('createdById', 'firstName lastName')
      .populate('updatedById', 'firstName lastName')
      .sort({ createdAt: -1 });

    // Get payments grouped by invoice
    const invoiceIds = invoices.map(inv => inv._id);
    const payments = await InvoicePayment.aggregate([
      { $match: { invoiceId: { $in: invoiceIds } } },
      {
        $group: {
          _id: "$invoiceId",
          totalPaid: { $sum: "$amount" },
          lastPaymentDate: { $max: "$received_on" }
        }
      }
    ]);

    // Map payments to invoice IDs for quick lookup
    const paymentMap = {};
    payments.forEach(p => {
      paymentMap[p._id.toString()] = {
        totalPaid: p.totalPaid,
        lastPaymentDate: p.lastPaymentDate
      };
    });

    // Create Excel workbook
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Invoice Report');

    // Add headers
    worksheet.columns = [
      { header: 'Invoice ID', key: 'invoiceId', width: 20 },
      { header: 'Invoice Date', key: 'invoiceDate', width: 15 },
      { header: 'Due Date', key: 'dueDate', width: 15 },
      { header: 'Customer Name', key: 'customerName', width: 25 },
      { header: 'Customer Email', key: 'customerEmail', width: 30 },
      { header: 'Customer Phone', key: 'customerPhone', width: 15 },
      { header: 'Status', key: 'status', width: 15 },
      // { header: 'Payment Method', key: 'paymentMethod', width: 15 },
      { header: 'Total Amount', key: 'totalAmount', width: 15 },
      { header: 'Purchase Value', key: 'purchaseValue', width: 15 },
      // { header: 'Total Paid', key: 'totalPaid', width: 15 },
      // { header: 'Remaining Balance', key: 'remainingBalance', width: 15 },
      // { header: 'Last Payment Date', key: 'lastPaymentDate', width: 15 },
      // { header: 'Taxable Amount', key: 'taxableAmount', width: 15 },
      // { header: 'Total Discount', key: 'totalDiscount', width: 15 },
      // { header: 'VAT', key: 'vat', width: 15 },
      // { header: 'Round Off', key: 'roundOff', width: 12 },
      // { header: 'Reference No', key: 'referenceNo', width: 20 },
      { header: 'Items Count', key: 'itemsCount', width: 12 },
      { header: 'Item Names', key: 'itemNames', width: 30 },
      { header: 'Item Quantities', key: 'itemQuantities', width: 20 },
      // { header: 'Item Rates', key: 'itemRates', width: 15 },
      // { header: 'Item Amounts', key: 'itemAmounts', width: 15 },
      // { header: 'Notes', key: 'notes', width: 30 },
      // { header: 'Terms & Conditions', key: 'termsConditions', width: 30 },
      { header: 'Created By', key: 'createdBy', width: 20 },
      // { header: 'Created At', key: 'createdAt', width: 20 },
      // { header: 'Updated By', key: 'updatedBy', width: 20 },
      // { header: 'Updated At', key: 'updatedAt', width: 20 }
    ];

    // Format date function
    const formatDate = (date) => {
      if (!date) return '';
      const d = new Date(date);
      return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
    };

    // Format amount function
    const formatAmount = (amount, symbol = '₹') => {
      if (!amount && amount !== 0) return '';
      return `${symbol}${amount.toFixed(2)}`;
    };

    // Add data rows
    invoices.forEach(invoice => {
      const paymentInfo = paymentMap[invoice._id.toString()] || { totalPaid: 0, lastPaymentDate: null };
      const remainingBalance = invoice.TotalAmount - paymentInfo.totalPaid;

      // Extract item information
      const itemNames = invoice.items?.map(item => item.name || item.productId?.name || 'Unknown') || [];
      const itemQuantities = invoice.items?.map(item => `${item.qty || 0} ${item.units || ''}`.trim()) || [];
      const itemRates = invoice.items?.map(item => formatAmount(item.rate || 0, invoice.currencyId?.symbol || '₹')) || [];
      const itemAmounts = invoice.items?.map(item => formatAmount(item.amount || 0, invoice.currencyId?.symbol || '₹')) || [];

      worksheet.addRow({
        invoiceId: invoice.invoiceNumber,
        invoiceDate: formatDate(invoice.invoiceDate),
        dueDate: formatDate(invoice.dueDate),
        customerName: invoice.billTo?.name || '',
        customerEmail: invoice.billTo?.email || '',
        customerPhone: invoice.billTo?.phone || '',
        status: invoice.status,
        // paymentMethod: invoice.payment_method || '',
        totalAmount: formatAmount(invoice.TotalAmount, invoice.currencyId?.symbol || '₹'),
        purchaseValue: `₹${invoice.purchaseValue || ''}`,
        // totalPaid: formatAmount(paymentInfo.totalPaid, invoice.currencyId?.symbol || '₹'),
        // remainingBalance: formatAmount(remainingBalance, invoice.currencyId?.symbol || '₹'),
        // lastPaymentDate: formatDate(paymentInfo.lastPaymentDate),
        // taxableAmount: formatAmount(invoice.taxableAmount, invoice.currencyId?.symbol || '₹'),
        // totalDiscount: formatAmount(invoice.totalDiscount, invoice.currencyId?.symbol || '₹'),
        // vat: formatAmount(invoice.vat, invoice.currencyId?.symbol || '₹'),
        // roundOff: invoice.roundOff || 0,
        // referenceNo: invoice.referenceNo || '',
        itemsCount: invoice.items?.length || 0,
        itemNames: itemNames.join('\n'),
        itemQuantities: itemQuantities.join('\n'),
        // itemRates: itemRates.join('\n'),
        // itemAmounts: itemAmounts.join('\n'),
        // notes: invoice.notes || '',
        // termsConditions: invoice.termsAndCondition || '',
        createdBy: invoice.createdById ?
          `${invoice.createdById.firstName || ''} ${invoice.createdById.lastName || ''}`.trim() : '',
        // createdAt: formatDate(invoice.createdAt),
        // updatedBy: invoice.updatedById ?
        //   `${invoice.updatedById.firstName || ''} ${invoice.updatedById.lastName || ''}`.trim() : '',
        // updatedAt: formatDate(invoice.updatedAt)
      });
    });

    // Style the header row
    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE0E0E0' }
    };
    worksheet.getRow(1).alignment = {
      vertical: 'middle',
      horizontal: 'center',
      wrapText: true
    };

    // Apply text wrapping and formatting to all data rows
    for (let i = 2; i <= worksheet.rowCount; i++) {
      const row = worksheet.getRow(i);

      // Apply wrapping to columns that might contain multiple lines (item columns)
      const wrapColumns = [11, 12];
      // const wrapColumns = [19, 20, 21, 22]; // Column indices for item-related columns

      wrapColumns.forEach(colIndex => {
        const cell = row.getCell(colIndex);
        cell.alignment = {
          wrapText: true,
          vertical: 'top'
        };
      });

      // Apply vertical top alignment to all cells
      row.eachCell(cell => {
        if (!cell.alignment) {
          cell.alignment = { vertical: 'top' };
        }
      });

      // Auto-adjust row height
      row.height = undefined;
    }

    // Set column widths for better readability
    worksheet.getColumn(1).width = 18;  // Invoice ID
    worksheet.getColumn(2).width = 12;  // Invoice Date
    worksheet.getColumn(3).width = 12;  // Due Date
    worksheet.getColumn(4).width = 25;  // Customer Name
    worksheet.getColumn(5).width = 30;  // Customer Email
    worksheet.getColumn(6).width = 15;  // Customer Phone
    worksheet.getColumn(7).width = 15;  // Status
    // worksheet.getColumn(8).width = 15;  // Payment Method
    worksheet.getColumn(9).width = 15;  // Total Amount
    // worksheet.getColumn(10).width = 15; // Total Paid
    // worksheet.getColumn(11).width = 15; // Remaining Balance
    // worksheet.getColumn(12).width = 15; // Last Payment Date
    // worksheet.getColumn(13).width = 15; // Taxable Amount
    // worksheet.getColumn(14).width = 15; // Total Discount
    // worksheet.getColumn(15).width = 12; // VAT
    // worksheet.getColumn(16).width = 12; // Round Off
    // worksheet.getColumn(17).width = 18; // Reference No
    worksheet.getColumn(18).width = 12; // Items Count
    worksheet.getColumn(19).width = 30; // Item Names
    worksheet.getColumn(20).width = 20; // Item Quantities
    // worksheet.getColumn(21).width = 15; // Item Rates
    // worksheet.getColumn(22).width = 15; // Item Amounts
    // worksheet.getColumn(23).width = 30; // Notes
    // worksheet.getColumn(24).width = 30; // Terms & Conditions
    worksheet.getColumn(25).width = 20; // Created By
    // worksheet.getColumn(26).width = 20; // Created At
    // worksheet.getColumn(27).width = 20; // Updated By
    // worksheet.getColumn(28).width = 20; // Updated At

    // Add auto-filter
    worksheet.autoFilter = {
      from: 'A1',
      to: `${String.fromCharCode(64 + worksheet.columns.length)}${worksheet.rowCount}`
    };

    // Set response headers for Excel download
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=invoice-report-${formatDate(new Date())}.xlsx`
    );

    // Write to response
    await workbook.xlsx.write(res);
    res.end();

  } catch (err) {
    console.error('Download invoice report error:', err);
    res.status(500).json({
      success: false,
      message: 'Error generating invoice report',
      error: err.message
    });
  }
};

const getAllInvoicesForPayment = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      status,
      search = '',
      customerId,
      startDate,
      endDate,
      payment_method
    } = req.query;

    const userId = req.user._id;
    const skip = (page - 1) * limit;

    const query = {
      isDeleted: false,
      parentInvoice: null,
      // statusFlag: "SENT"
    };

    if (status && ['DRAFT', 'SENT', 'PAID', 'OVERDUE', 'CANCELLED', 'REFUNDED', 'PARTIALLY_PAID', "UNPAID"].includes(status)) {
      query.status = status;
    }

    if (customerId && mongoose.Types.ObjectId.isValid(customerId)) {
      query.customerId = customerId;
    }

    if (payment_method) {
      query.payment_method = payment_method;
    }

    // Add date range filter
    if (startDate || endDate) {
      query.invoiceDate = {};

      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        query.invoiceDate.$gte = start;
      }

      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.invoiceDate.$lte = end;
      }
    }

    if (search) {
      const searchRegex = new RegExp(search, 'i');
      query.$or = [
        { invoiceNumber: searchRegex },
        { referenceNo: searchRegex },
        { 'items.name': searchRegex },
        { notes: searchRegex },
        { 'customerId.name': searchRegex }
      ];
    }

    const total = await Invoice.countDocuments(query);

    const invoices = await Invoice.find(query)
      .populate('customerId', 'name email phone image')
      .populate('billFrom', 'name email phone companyName')
      .populate('billTo', 'name email phone billingAddress image')
      .populate('bank', 'accountHoldername bankName branchName accountNumber IFSCCode')
      .populate('currencyId', 'name symbol')
      .populate('createdById', 'firstName lastName')
      .populate('updatedById', 'firstName lastName')
      .sort({ createdAt: 1 })
      .skip(skip)
      .limit(Number(limit));

    // Get payments grouped by invoice
    const invoiceIds = invoices.map(inv => inv._id);
    const payments = await InvoicePayment.aggregate([
      { $match: { invoiceId: { $in: invoiceIds } } },
      {
        $group: {
          _id: "$invoiceId",
          totalPaid: { $sum: "$amount" },
          lastPaymentDate: { $max: "$received_on" }
        }
      }
    ]);

    // Map payments to invoice IDs for quick lookup
    const paymentMap = {};
    payments.forEach(p => {
      paymentMap[p._id.toString()] = {
        totalPaid: p.totalPaid,
        lastPaymentDate: p.lastPaymentDate
      };
    });

    const lastInvoice = await Invoice.findOne()
      .sort({ invoiceNumber: -1 })
      .select('invoiceNumber');

    let nextInvoiceNumber = 'INV-000001';
    if (lastInvoice && lastInvoice.invoiceNumber) {
      const lastNumber = parseInt(lastInvoice.invoiceNumber.split('-')[1]);
      nextInvoiceNumber = `INV-${String(lastNumber + 1).padStart(6, '0')}`;
    }

    const baseUrl = `${req.protocol}://${req.get('host')}/`;

    const formattedInvoices = invoices.map((invoice) => {
      const formatDate = (date) => {
        if (!date) return null;
        const d = new Date(date);
        const day = d.getDate().toString().padStart(2, '0');
        const month = d.toLocaleString('default', { month: 'short' });
        const year = d.getFullYear();
        return `${day}, ${month} ${year}`;
      };

      // Current Details
      const currencyDetails = invoice.currencyId ? {
        id: invoice.currencyId._id,
        name: invoice.currencyId.name,
        symbol: invoice.currencyId.symbol
      } : null;

      const customerDetails = invoice.customerId ? {
        id: invoice.customerId._id,
        name: invoice.customerId.name || '',
        email: invoice.customerId.email || null,
        phone: invoice.customerId.phone || null,
        // image: invoice.customerId.image
        //   ? `${baseUrl}${invoice.customerId.image.replace(/\\/g, '/')}`
        //   : '',
        image: invoice.customerId.image
          ? getImageUrl(invoice.customerId.image)
          : ''
      } : null;

      const billFromDetails = invoice.billFrom ? {
        id: invoice.billFrom._id,
        name: invoice.billFrom.name || '',
        email: invoice.billFrom.email || null,
        phone: invoice.billFrom.phone || null,
        companyName: invoice.billFrom.companyName || null
      } : null;

      const billToDetails = invoice.billTo ? {
        id: invoice.billTo._id,
        name: invoice.billTo.name || '',
        email: invoice.billTo.email || null,
        phone: invoice.billTo.phone || null,
        billingAddress: invoice.billTo.billingAddress || null,
        // image: invoice.billTo.image
        //   ? `${baseUrl}${invoice.billTo.image.replace(/\\/g, '/')}`
        //   : '',
        image: invoice.billTo.image
          ? getImageUrl(invoice.billTo.image)
          : ''
      } : null;

      const bankDetails = invoice.bank ? {
        accountHoldername: invoice.bank.accountHoldername || '',
        bankName: invoice.bank.bankName || '',
        branchName: invoice.bank.branchName || '',
        accountNumber: invoice.bank.accountNumber || '',
        IFSCCode: invoice.bank.IFSCCode || ''
      } : null;

      const signatureImage = invoice.signatureImage
        ? `${baseUrl}${invoice.signatureImage.replace(/\\/g, '/')}`
        : null;

      const signatureDetails = invoice.sign_type === 'eSignature' ? {
        name: invoice.signatureName || null,
        image: signatureImage
      } : null;

      const formattedItems = invoice.items.map(item => ({
        id: item._id,
        productId: item.productId?._id || null,
        name: item.name || (item.productId?.name || ''),
        description: item.productId?.description || '',
        key: item.key || 0,
        quantity: item.quantity,
        units: item.units,
        unit: item.unit ? {
          id: item.unit._id,
          name: item.unit.name,
          symbol: item.unit.symbol
        } : null,
        rate: item.rate,
        discount: item.discount,
        tax: item.tax,
        taxInfo: item.taxInfo,
        amount: item.amount,
        discountType: item.discountType
      }));

      // Payment info
      const paymentInfo = paymentMap[invoice._id.toString()] || { totalPaid: 0, lastPaymentDate: null };

      return {
        id: invoice._id,
        invoiceNumber: invoice.invoiceNumber,
        customer: customerDetails,
        invoiceDate: formatDate(invoice.invoiceDate),
        dueDate: formatDate(invoice.dueDate),
        referenceNo: invoice.referenceNo,
        status: invoice.status,
        payment_method: invoice.payment_method,
        taxableAmount: round4(invoice.taxableAmount),
        totalDiscount: round4(invoice.totalDiscount),
        vat: invoice.vat,
        TotalAmount: round4(invoice.TotalAmount),
        roundOff: invoice.roundOff,
        totalPaid: round4(paymentInfo.totalPaid),
        remainingBalance: round4(invoice.TotalAmount - paymentInfo.totalPaid),
        lastPaymentDate: formatDate(paymentInfo.lastPaymentDate),
        items: formattedItems,
        itemsCount: invoice.items.length,
        billFrom: billFromDetails,
        billTo: billToDetails,
        bank: bankDetails,
        notes: invoice.notes,
        termsAndCondition: invoice.termsAndCondition,
        isRecurring: invoice.isRecurring,
        recurring: invoice.isRecurring ? invoice.recurring : null,
        recurringDuration: invoice.isRecurring ? invoice.recurringDuration : null,
        sign_type: invoice.sign_type,
        signature: signatureDetails,
        currency: currencyDetails,
        createdBy: invoice.createdById ? {
          id: invoice.createdById._id,
          name: `${invoice.createdById.firstName || ''} ${invoice.createdById.lastName || ''}`.trim()
        } : null,
        updatedBy: invoice.updatedById ? {
          id: invoice.updatedById._id,
          name: `${invoice.updatedById.firstName || ''} ${invoice.updatedById.lastName || ''}`.trim()
        } : null,
        createdAt: formatDate(invoice.createdAt),
        updatedAt: formatDate(invoice.updatedAt)
      };
    });

    res.status(200).json({
      success: true,
      message: 'Invoices retrieved successfully',
      data: {
        invoices: formattedInvoices,
        nextInvoiceNumber,
        pagination: {
          total,
          page: Number(page),
          limit: Number(limit),
          totalPages: Math.ceil(total / limit)
        }
      }
    });

  } catch (err) {
    console.error('List invoices error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching invoices',
      error: err.message
    });
  }
};

const getPaymentHistoryByInvoiceId = async (req, res) => {
  try {
    const { invoiceId } = req.params;

    // Find all payments for this invoice
    const payments = await InvoicePayment.find({
      invoiceId: invoiceId,
    })
      .populate({
        path: "invoiceId",
        select: "invoiceNumber billTo items",
        populate: {
          path: "billTo",
          model: "Customer",
          select: "name email phone image"
        }
      })
      .populate({
        path: "payment_method",
        model: "PaymentMode",
        select: "name slug status"
      })
      .sort({ received_on: -1 }); // Most recent first

    const paymentCurrency = await Invoice.findOne({
      _id: invoiceId,
      isDeleted: false
    })
      .populate('currencyId', 'name symbol')
      .lean();

    // Current Details
    const currencyDetails = paymentCurrency?.currencyId ? {
      id: paymentCurrency.currencyId._id,
      name: paymentCurrency.currencyId.name,
      symbol: paymentCurrency.currencyId.symbol,
      amount: paymentCurrency.currencyId.amount,
    } : null;

    // Calculate payment summary
    const totalPaid = payments.reduce((sum, payment) => sum + (payment.amount || 0), 0);
    const totalPayValue = payments.reduce((sum, payment) => sum + (payment.payValue || 0), 0);
    const lastPaymentDate = payments.length > 0 ? payments[0].received_on : null;
    const firstPaymentDate = payments.length > 0 ? payments[payments.length - 1].received_on : null;

    // Get invoice details
    const invoice = payments[0]?.invoiceId || null;

    return res.status(200).json({
      success: true,
      data: {
        invoice: invoice ? {
          id: invoice._id,
          invoiceNumber: invoice.invoiceNumber,
          customerName: invoice.billTo?.name || '',
          totalAmount: invoice.items?.reduce((sum, item) => sum + (item.payValue || 0), 0) || 0
        } : null,
        payments: payments.map(payment => ({
          id: payment._id,
          paymentId: payment.paymentId,
          amount: payment.amount,
          paymentDate: payment.received_on,
          paymentMode: payment.payment_method ? {
            id: payment.payment_method._id,
            name: payment.payment_method.name,
            slug: payment.payment_method.slug
          } : null,
          sourceType: payment.sourceType || 'MANUAL',
          referenceNumber: payment.referenceNo || '',
          notes: payment.notes || '',
          createdAt: payment.createdAt,
          createdBy: payment.createdBy
        })),
        summary: {
          totalPayments: payments.length,
          totalAmount: totalPaid,
          totalPayValue,
          currency: currencyDetails,
          lastPaymentDate: lastPaymentDate,
          firstPaymentDate: firstPaymentDate
        }
      }
    });
  } catch (error) {
    console.error("Error fetching payment history:", error);
    return res.status(500).json({
      message: "Failed to fetch payment history",
      error: error.message
    });
  }
};


// controller
const getAvailableQtyForInvoice = async (req, res) => {
  try {
    const { saleOrderId, productId, invoiceDate } = req.query;

    if (!saleOrderId || !productId || !invoiceDate) {
      return res.status(400).json({
        success: false,
        message: 'saleOrderId, productId and invoiceDate are required'
      });
    }

    // console.log(saleOrderId, productId, invoiceDate);

    // 1. MRINs for this sale order whose finished good matches the selected product
    const mrins = await MRIN.find({
      saleOrderId,
      finalGood: productId
    }).select('_id');


    if (!mrins.length) {
      return res.status(200).json({ success: true, data: { qty: 0 } });
    }

    const mrinIds = mrins.map(m => m._id);

    // 2. FinalGoodLog entries for those MRINs, created on/after invoiceDate
    const date = new Date(invoiceDate);
    date.setHours(23, 59, 59, 999); // normalize to start of day, optional but safer

    const logs = await FinalGoodLog.find({
      mrin: { $in: mrinIds },
      createdAt: { $lte: date }
    }).select('availableQty');


    // 3. Sum availableQty
    const totalQty = logs.reduce((sum, log) => sum + (log.availableQty || 0), 0);

    res.status(200).json({
      success: true,
      data: { qty: totalQty }
    });
  } catch (err) {
    console.error('Get available qty error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching available quantity',
      error: err.message
    });
  }
};


module.exports = {
  createInvoice,
  updateInvoiceStatus,
  sendInvoiceEmail,
  updateInvoice,
  getInvoice,
  getAllInvoices,
  getChildInvoices,
  listInvoicesMinimal,
  // getInvoicePaymentDetails,
  getInvoicePaymentDetailsWithVoucher,
  convertQuotationToInvoice,
  recordInvoicePayment,
  listInvoicesMinimalWithoutChallan,
  getNextInvoiceNumber,
  deleteInvoice,
  getSaleOrders,
  getMrinDetailsForInvoice,
  downloadInvoiceReport,
  getAllInvoicesForPayment,
  getPaymentHistoryByInvoiceId,
  getAvailableQtyForInvoice
};