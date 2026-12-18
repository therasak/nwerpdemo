const mongoose = require("mongoose");
const Purchase = require("@models/Purchase");
const Product = require("@models/Product");
// const SupplierPayment = require("@models/SupplierPayment");
const Inventory = require("@models/Inventory");
const User = require("@models/User");
const Supplier = require("@models/Supplier");
const Grn = require("@models/Grn");
const Iir = require("@models/Iir");
const inventoryLog = require("@models/InventoryLog");
const {validationResult} = require("express-validator");
const ExcelJS = require('exceljs');
const getImageUrl = require('@utils/getImageUrl')
const generateDocId = require('@utils/generateDocId');

// const updateIir = async (req, res) => {
//   const session = await mongoose.startSession();

//   try {
//     session.startTransaction();

//     const errors = validationResult(req);
//     if (!errors.isEmpty()) {
//       if (session.inTransaction()) await session.abortTransaction();
//       session.endSession();
//       return res.status(400).json({ errors: errors.array() });
//     }

//     const {
//       grnId,
//       purchaseId,
//       purchaseOrderId,
//       userId,
//       billFrom,
//       billTo,
//       purchaseDate,
//       iirDate,
//       variableSample,
//       attributeSample,
//       itemId,
//       testReportReceived,
//       isRohsApplication,
//       subAssembliesChecked,
//       subAssembliesAvlb,
//       lotStatus,
//       sharedInstruments,
//       acceptedQty,
//       rejectedQty,
//       iirRemarks,
//       visualInspections,
//       dimensionalMeasurements,
//       instrumentId,
//       instrumentName,
//       instNo,
//       note,
//       createdById
//     } = req.body;

//     // VALIDATIONS
//     if (!grnId || !itemId) {
//       await session.abortTransaction();
//       session.endSession();
//       return res.status(400).json({
//         message: "GRN ID and Item ID are required"
//       });
//     }

//     if (!purchaseId) {
//       if (session.inTransaction()) await session.abortTransaction();
//       session.endSession();
//       return res.status(400).json({ message: "Purchase ID is required" });
//     }

//     if (!billFrom || !billTo) {
//       if (session.inTransaction()) await session.abortTransaction();
//       session.endSession();
//       return res.status(400).json({ message: "Bill from and Bill to are required" });
//     }

//     const billFromUser = await User.findById(billFrom).session(session);
//     const billToUser = await Supplier.findById(billTo).session(session);

//     if (!billFromUser || !billToUser) {
//       if (session.inTransaction()) await session.abortTransaction();
//       session.endSession();
//       return res.status(422).json({ message: "Invalid bill from or bill to user ID" });
//     }

//     let parsedSharedInstruments =
//       typeof sharedInstruments === "string"
//         ? JSON.parse(sharedInstruments)
//         : sharedInstruments || [];

//     const validInstruments = parsedSharedInstruments.every(inst =>
//       inst.instrumentId && inst.instrumentName
//     );

//     if (!validInstruments) {
//       await session.abortTransaction();
//       session.endSession();
//       return res.status(400).json({
//         message: "Invalid instruments data"
//       });
//     }

//     if (!testReportReceived) {
//       if (session.inTransaction()) await session.abortTransaction();
//       session.endSession();
//       return res.status(400).json({ message: "Test report received status is required" });
//     }

//     if (!isRohsApplication) {
//       if (session.inTransaction()) await session.abortTransaction();
//       session.endSession();
//       return res.status(400).json({ message: "ROHS application status is required" });
//     }

//     // Fetch purchase Data
//     const purchase = await Purchase.findById(purchaseId).session(session);

//     if (!purchase) {
//       await session.abortTransaction();
//       session.endSession();
//       return res.status(404).json({ message: "Purchase not found" });
//     }

//     // Fetch GRN to get breakdown data
//     const grn = await Grn.findById(grnId).session(session);

//     if (!grn) {
//       await session.abortTransaction();
//       session.endSession();
//       return res.status(404).json({ message: "GRN not found" });
//     }

//     // Get breakdown items for this specific product
//     const productBreakdown = grn.breakdown?.filter(
//       b => b.productId === itemId && b.quantity > 0
//     ) || [];

//     // Validate that breakdown exists
//     if (productBreakdown.length === 0) {
//       await session.abortTransaction();
//       session.endSession();
//       return res.status(400).json({
//         message: "No breakdown items found for this product in the GRN"
//       });
//     }

//     // Calculate total breakdown quantity
//     const totalBreakdownQty = productBreakdown.reduce(
//       (sum, item) => sum + (item.quantity || 0),
//       0
//     );

//     // Validate that breakdown total matches accepted quantity
//     if (lotStatus === "accepted" || lotStatus === "deviation") {
//       if (Math.abs(totalBreakdownQty - acceptedQty) > 0.01) {
//         await session.abortTransaction();
//         session.endSession();
//         return res.status(400).json({
//           message: `Breakdown total quantity (${totalBreakdownQty}) does not match accepted quantity (${acceptedQty})`
//         });
//       }
//     } else if (lotStatus === "rejected") {
//       console.log("Lot rejected - skipping inventory update and breakdown validation");
//     }

//     // PARSE JSON FIELDS
//     let parsedVisualInspections = visualInspections;
//     if (typeof visualInspections === "string") {
//       try {
//         parsedVisualInspections = JSON.parse(visualInspections);
//       } catch (e) {
//         console.error("Error parsing visualInspections:", e);
//         parsedVisualInspections = [];
//       }
//     }

//     let parsedDimensionalMeasurements =
//       typeof dimensionalMeasurements === "string"
//         ? JSON.parse(dimensionalMeasurements)
//         : dimensionalMeasurements || [];

//     // --------------------------------
//     // TRANSFORM DIMENSIONAL DATA
//     if (parsedDimensionalMeasurements.length > 0) {
//       parsedDimensionalMeasurements = parsedDimensionalMeasurements.map(sample => {
//         const { productId, sampleNumber, status, measuredValues } = sample;

//         return {
//           productId,
//           sampleNumber: Number(sampleNumber),
//           status,
//           measuredValues: measuredValues || [],
//           // instruments: instruments || []
//         };
//       });

//       // VALIDATION
//       const isValid = parsedDimensionalMeasurements.every(sample =>
//         sample.productId &&
//         sample.sampleNumber &&
//         sample.status &&
//         Array.isArray(sample.measuredValues)
//       );

//       if (!isValid) {
//         await session.abortTransaction();
//         session.endSession();
//         return res.status(400).json({
//           message:
//             "Each dimensional sample must contain productId, sampleNumber, status"
//         });
//       }
//     }

//     // PREPARE DATA

//     const iirData = {
//       grnId,
//       purchaseId,
//       purchaseOrderId: purchaseOrderId || "",
//       userId,
//       billFrom,
//       billTo,
//       purchaseDate: purchaseDate ? new Date(purchaseDate) : new Date(),
//       iirDate: iirDate ? new Date(iirDate) : new Date(),
//       variableSample: variableSample || 0,
//       attributeSample: attributeSample || 0,
//       itemId: itemId,
//       testReportReceived,
//       isRohsApplication,
//       subAssembliesChecked,
//       subAssembliesAvlb: subAssembliesAvlb || 0,
//       lotStatus,
//       acceptedQty: acceptedQty || 0,
//       rejectedQty: rejectedQty || 0,
//       iirRemarks: iirRemarks || "",
//       visualInspections: parsedVisualInspections || [],
//       dimensionalSamples: parsedDimensionalMeasurements || [],
//       instrumentId: instrumentId || null,
//       instrumentName: instrumentName || null,
//       instruments: parsedSharedInstruments,
//       instNo: instNo || null,
//       note: note || "If any material is approved under deviation get the approval from MR or customer",
//       createdById,
//       updatedAt: new Date()
//     };

//     // CHECK EXISTING IIR
//     const existingIIR = await Iir.findOne({
//       grnId: grnId,
//       itemId: itemId
//     }).session(session);

//     if (existingIIR) {
//       await session.abortTransaction();
//       session.endSession();
//       return res.status(400).json({
//         message: "IIR already exists for this GRN and Item"
//       });
//     }

//     // Generate IIR number
//     const iirNumber = await generateDocId("IIR", session);
//     iirData.iirNumber = iirNumber;

//     const iir = new Iir(iirData);
//     await iir.save({ session });

//     const message = "IIR created successfully";

//     // ---------- INVENTORY LOG UPDATES WITH BREAKDOWN ----------
//     let inventoryLogs = [];

//     // Delete existing inventory logs for this GRN and product
//     if (lotStatus === "accepted" || lotStatus === "deviation") {
//       // Delete existing inventory logs for this GRN and product
//       await inventoryLog.deleteMany({
//         grnId: grnId,
//         productId: itemId
//       }).session(session);

//       // Create new inventory logs for each breakdown item
//       for (const breakdownItem of productBreakdown) {
//         const logData = {
//           productId: itemId,
//           grnId: grnId,
//           openingQty: breakdownItem.quantity,
//           availableQty: breakdownItem.quantity,
//           note: breakdownItem.note || '',
//           traceability: breakdownItem.traceability || '',
//           breakdownId: breakdownItem.id, // Store the breakdown item ID for reference
//           createdBy: userId,
//           createdAt: new Date()
//         };

//         const inventoryLogEntry = new inventoryLog(logData);
//         await inventoryLogEntry.save({ session });
//         inventoryLogs.push(inventoryLogEntry);
//       }

//       // Update Inventory master with total quantity
//       const existingInventory = await Inventory.findOne({
//         productId: itemId
//       }).session(session);

//       // Calculate old total quantity from previous inventory logs
//       const oldLogs = await inventoryLog.find({
//         productId: itemId,
//         grnId: { $ne: grnId } // Exclude current GRN
//       }).session(session);

//       const oldTotalQty = oldLogs.reduce((sum, log) => sum + (log.availableQty || 0), 0);

//       if (existingInventory) {
//         // Update existing inventory: oldTotalQty + new breakdown total
//         existingInventory.quantity = Number(oldTotalQty) + Number(acceptedQty);

//         if (existingInventory.quantity < 0) {
//           throw new Error("Inventory quantity cannot be negative");
//         }

//         existingInventory.updatedAt = new Date();
//         await existingInventory.save({ session });
//       } else {
//         // Create new inventory with breakdown total
//         await Inventory.create([{
//           productId: itemId,
//           quantity: acceptedQty,
//           userId: userId,
//           createdAt: new Date()
//         }], { session });
//       }

//       // ---------- UPDATE PRODUCT INVENTORY LOG ----------
//       const product = await Product.findById(itemId).session(session);
//       if (product) {
//         const lastLog =
//           product.inventoryLogs.length > 0
//             ? product.inventoryLogs[product.inventoryLogs.length - 1]
//             : null;

//         const previousBalance = lastLog ? lastLog.balanceStock : 0;

//         const newBalance = Number(previousBalance) + Number(acceptedQty)

//         const newProductLog = {
//           date: new Date(),
//           referenceNo: grn.grnNumber,
//           openingStock: acceptedQty,
//           balanceStock: newBalance,
//           signType: "increase"
//         }

//         product.inventoryLogs.push(newProductLog);

//         await product.save({ session });
//       }
//     } else if (lotStatus === "rejected") {
//       // since no inventory should be added
//       await inventoryLog.deleteMany({
//         grnId: grnId,
//         productId: itemId
//       }).session(session);

//       inventoryLogs = [];

//       console.log("Lot rejected - no inventory logs created");
//     }

//     // COMMIT TRANSACTION
//     await session.commitTransaction();
//     session.endSession();

//     // POPULATE AFTER COMMIT
//     const populatedIIR = await Iir.findById(iir._id)
//       .populate("billFrom", "firstName lastName email companyName siteLogo address city state")
//       .populate("billTo", "firstName lastName email phone gst profileImage")
//       .populate("userId", "firstName lastName")

//     return res.status(200).json({
//       success: true,
//       message,
//       data: {
//         iir: populatedIIR,
//         inventoryLogs: inventoryLogs // Return created inventory logs
//       }
//     });

//   } catch (err) {
//     try {
//       if (session.inTransaction()) {
//         await session.abortTransaction();
//       }
//     } catch (abortError) {
//       console.error("Abort error:", abortError);
//     }

//     session.endSession();

//     console.error("Error in updateIir:", err);

//     return res.status(500).json({
//       success: false,
//       message: "Error processing IIR",
//       error: err.message
//     });
//   }
// };

const updateIir = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      if (session.inTransaction()) await session.abortTransaction();
      session.endSession();
      return res.status(400).json({errors: errors.array()});
    }

    const {
      grnId,
      purchaseId,
      purchaseOrderId,
      userId,
      billFrom,
      billTo,
      purchaseDate,
      iirDate,
      variableSample,
      attributeSample,
      itemId,
      testReportReceived,
      isRohsApplication,
      subAssembliesChecked,
      subAssembliesAvlb,
      lotStatus,
      sharedInstruments,
      acceptedQty,
      rejectedQty,
      iirRemarks,
      visualInspections,
      dimensionalMeasurements,
      instrumentId,
      instrumentName,
      instNo,
      note,
      createdById,
      breakdown
    } = req.body;

    // VALIDATIONS
    if (!grnId || !itemId) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({
        message: "GRN ID and Item ID are required"
      });
    }

    if (!purchaseId) {
      if (session.inTransaction()) await session.abortTransaction();
      session.endSession();
      return res.status(400).json({message: "Purchase ID is required"});
    }

    if (!billFrom || !billTo) {
      if (session.inTransaction()) await session.abortTransaction();
      session.endSession();
      return res.status(400).json({message: "Bill from and Bill to are required"});
    }

    const billFromUser = await User.findById(billFrom).session(session);
    const billToUser = await Supplier.findById(billTo).session(session);

    if (!billFromUser || !billToUser) {
      if (session.inTransaction()) await session.abortTransaction();
      session.endSession();
      return res.status(422).json({message: "Invalid bill from or bill to user ID"});
    }

    let parsedSharedInstruments =
      typeof sharedInstruments === "string"
        ? JSON.parse(sharedInstruments)
        : sharedInstruments || [];

    const validInstruments = parsedSharedInstruments.every(inst =>
      inst.instrumentId && inst.instrumentName
    );

    // breakdown Parsed
    let parsedBreakDown = [];

    if (req.body.breakDownData) {
      parsedBreakDown =
        typeof req.body.breakDownData === "string"
          ? JSON.parse(req.body.breakDownData)
          : req.body.breakDownData;
    }

    if (!validInstruments) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({
        message: "Invalid instruments data"
      });
    }

    if (!testReportReceived) {
      if (session.inTransaction()) await session.abortTransaction();
      session.endSession();
      return res.status(400).json({message: "Test report received status is required"});
    }

    if (!isRohsApplication) {
      if (session.inTransaction()) await session.abortTransaction();
      session.endSession();
      return res.status(400).json({message: "ROHS application status is required"});
    }

    // Fetch purchase Data
    const purchase = await Purchase.findById(purchaseId).session(session);

    if (!purchase) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({message: "Purchase not found"});
    }

    // Fetch GRN to get breakdown data
    const grn = await Grn.findById(grnId).session(session);

    if (!grn) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({message: "GRN not found"});
    }

    if (
      lotStatus === "deviation" &&
      parsedBreakDown.breakdown &&
      Array.isArray(parsedBreakDown.breakdown)
    ) {
      // Keep breakdowns of other products
      const otherProducts = grn.breakdown.filter(
        item => item.productId !== itemId
      );

      // Only keep rows with qty > 0
      const updatedProductBreakdown = parsedBreakDown.breakdown
        .filter(item => Number(item.qty) > 0)
        .map(item => ({
          productId: item.productId,
          quantity: Number(item.qty),
          traceability: item.traceability || "",
          note: item.note || ""
        }));

      // Replace the breakdown for this product
      grn.breakdown = [
        ...otherProducts,
        ...updatedProductBreakdown
      ];

      await grn.save({session});
    }

    // Get breakdown items for this specific product
    const productBreakdown = grn.breakdown?.filter(
      b => b.productId === itemId && b.quantity > 0
    ) || [];

    // Validate that breakdown exists
    if (productBreakdown.length === 0) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({
        message: "No breakdown items found for this product in the GRN"
      });
    }

    // Calculate total breakdown quantity
    const totalBreakdownQty = productBreakdown.reduce(
      (sum, item) => sum + (item.quantity || 0),
      0
    );

    // Validate that breakdown total matches accepted quantity
    if (lotStatus === "accepted") {
      if (Math.abs(totalBreakdownQty - acceptedQty) > 0.01) {
        await session.abortTransaction();
        session.endSession();
        return res.status(400).json({
          message: `Breakdown total quantity (${totalBreakdownQty}) does not match accepted quantity (${acceptedQty})`
        });
      }
    } else if (lotStatus === "rejected") {
      console.log("Lot rejected - skipping inventory update and breakdown validation");
    }



    // PARSE JSON FIELDS
    let parsedVisualInspections = visualInspections;
    if (typeof visualInspections === "string") {
      try {
        parsedVisualInspections = JSON.parse(visualInspections);
      } catch (e) {
        console.error("Error parsing visualInspections:", e);
        parsedVisualInspections = [];
      }
    }

    let parsedDimensionalMeasurements =
      typeof dimensionalMeasurements === "string"
        ? JSON.parse(dimensionalMeasurements)
        : dimensionalMeasurements || [];

    // TRANSFORM DIMENSIONAL DATA
    if (parsedDimensionalMeasurements.length > 0) {
      parsedDimensionalMeasurements = parsedDimensionalMeasurements.map(sample => {
        const {productId, sampleNumber, status, measuredValues, cavity} = sample;

        return {
          productId,
          sampleNumber: Number(sampleNumber),
          status,
          measuredValues: measuredValues || [],
          cavity: cavity || '',
        };
      });

      const isValid = parsedDimensionalMeasurements.every(sample =>
        sample.productId &&
        sample.sampleNumber &&
        sample.status &&
        Array.isArray(sample.measuredValues)
      );

      if (!isValid) {
        await session.abortTransaction();
        session.endSession();
        return res.status(400).json({
          message:
            "Each dimensional sample must contain productId, sampleNumber, status"
        });
      }
    }

    const iirData = {
      grnId,
      purchaseId,
      purchaseOrderId: purchaseOrderId || "",
      userId,
      billFrom,
      billTo,
      purchaseDate: purchaseDate ? new Date(purchaseDate) : new Date(),
      iirDate: iirDate ? new Date(iirDate) : new Date(),
      variableSample: variableSample || 0,
      attributeSample: attributeSample || 0,
      itemId: itemId,
      testReportReceived,
      isRohsApplication,
      subAssembliesChecked,
      subAssembliesAvlb: subAssembliesAvlb || 0,
      lotStatus,
      acceptedQty: acceptedQty || 0,
      rejectedQty: rejectedQty || 0,
      iirRemarks: iirRemarks || "",
      visualInspections: parsedVisualInspections || [],
      dimensionalSamples: parsedDimensionalMeasurements || [],
      instrumentId: instrumentId || null,
      instrumentName: instrumentName || null,
      instruments: parsedSharedInstruments,
      instNo: instNo || null,
      note: note || "If any material is approved under deviation get the approval from MR or customer",
      createdById,
      approvalStatus: 'pending',
      updatedAt: new Date()
    };

    // CHECK EXISTING IIR
    const existingIIR = await Iir.findOne({
      grnId: grnId,
      itemId: itemId
    }).session(session);

    if (existingIIR) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({
        message: "IIR already exists for this GRN and Item"
      });
    }

    // Generate IIR number
    const iirNumber = await generateDocId("IIR", session);
    iirData.iirNumber = iirNumber;

    const iir = new Iir(iirData);
    await iir.save({session});

    const message = "IIR created successfully";

    // COMMIT TRANSACTION
    await session.commitTransaction();
    session.endSession();

    // POPULATE AFTER COMMIT
    const populatedIIR = await Iir.findById(iir._id)
      .populate("billFrom", "firstName lastName email companyName siteLogo address city state")
      .populate("billTo", "firstName lastName email phone gst profileImage")
      .populate("userId", "firstName lastName");

    return res.status(200).json({
      success: true,
      message,
      data: {
        iir: populatedIIR,
        approvalStatus: 'pending',
        message: 'IIR created successfully. Please approve to update inventory.'
      }
    });

  } catch (err) {
    try {
      if (session.inTransaction()) {
        await session.abortTransaction();
      }
    } catch (abortError) {
      console.error("Abort error:", abortError);
    }

    session.endSession();

    console.error("Error in updateIir:", err);

    return res.status(500).json({
      success: false,
      message: "Error processing IIR",
      error: err.message
    });
  }
};

const approveIir = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const {iirId, userId, approvedById} = req.body;

    if (!iirId) {
      return res.status(400).json({
        success: false,
        message: "IIR ID is required"
      });
    }

    // Find the IIR
    const iir = await Iir.findById(iirId).session(session);

    if (!iir) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({
        success: false,
        message: "IIR not found"
      });
    }

    // Check if already approved
    if (iir.approvalStatus === 'approved') {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({
        success: false,
        message: "IIR is already approved"
      });
    }

    // Check if rejected
    // if (iir.lotStatus === 'rejected') {
    //   await session.abortTransaction();
    //   session.endSession();
    //   return res.status(400).json({
    //     success: false,
    //     message: "Cannot approve a rejected IIR"
    //   });
    // }

    // Only process inventory for accepted or deviation
    if (iir.lotStatus === "accepted" || iir.lotStatus === "deviation") {
      // Fetch GRN to get breakdown data
      const grn = await Grn.findById(iir.grnId).session(session);

      if (!grn) {
        await session.abortTransaction();
        session.endSession();
        return res.status(404).json({
          success: false,
          message: "GRN not found"
        });
      }

      // Get breakdown items for this specific product
      const productBreakdown = (grn.breakdown || []).filter(
        b =>
          b.productId.toString() === iir.itemId.toString() &&
          Number(b.quantity) > 0
      );

      if (productBreakdown.length === 0) {
        await session.abortTransaction();
        session.endSession();
        return res.status(400).json({
          success: false,
          message: "No breakdown items found for this product in the GRN"
        });
      }

      // DELETE existing inventory logs for this GRN and product (if any)
      await inventoryLog.deleteMany({
        grnId: iir.grnId,
        productId: iir.itemId
      }).session(session);

      // CREATE new inventory logs for each breakdown item
      const inventoryLogs = [];
      for (const breakdownItem of productBreakdown) {
        const logData = {
          productId: iir.itemId,
          grnId: iir.grnId,
          openingQty: breakdownItem.quantity,
          availableQty: breakdownItem.quantity,
          note: breakdownItem.note || '',
          traceability: breakdownItem.traceability || '',
          breakdownId: breakdownItem.id,
          createdBy: userId,
          createdAt: new Date()
        };

        const inventoryLogEntry = new inventoryLog(logData);
        await inventoryLogEntry.save({session});
        inventoryLogs.push(inventoryLogEntry);
      }

      // UPDATE Inventory master with total quantity
      const existingInventory = await Inventory.findOne({
        productId: iir.itemId
      }).session(session);

      // Calculate old total quantity from previous inventory logs (excluding current GRN)
      const oldLogs = await inventoryLog.find({
        productId: iir.itemId,
        grnId: {$ne: iir.grnId}
      }).session(session);

      const oldTotalQty = oldLogs.reduce((sum, log) => sum + (log.availableQty || 0), 0);

      if (existingInventory) {
        // Update existing inventory
        existingInventory.quantity = Number(oldTotalQty) + Number(iir.acceptedQty);

        if (existingInventory.quantity < 0) {
          throw new Error("Inventory quantity cannot be negative");
        }

        existingInventory.updatedAt = new Date();
        await existingInventory.save({session});
      } else {
        // Create new inventory
        await Inventory.create([{
          productId: iir.itemId,
          quantity: iir.acceptedQty,
          userId: userId,
          createdAt: new Date()
        }], {session});
      }

      // UPDATE Product inventory log
      const product = await Product.findById(iir.itemId).session(session);
      if (product) {
        const lastLog = product.inventoryLogs.length > 0
          ? product.inventoryLogs[product.inventoryLogs.length - 1]
          : null;

        const previousBalance = lastLog ? lastLog.balanceStock : 0;
        const newBalance = Number(previousBalance) + Number(iir.acceptedQty);

        const newProductLog = {
          date: new Date(),
          referenceNo: grn.grnNumber,
          openingStock: iir.acceptedQty,
          balanceStock: newBalance,
          signType: "increase"
        };

        product.inventoryLogs.push(newProductLog);
        await product.save({session});
      }

      // Update inventoryLogs in response
      var createdInventoryLogs = inventoryLogs;
    } else {
      // For rejected status, ensure no inventory logs exist
      await inventoryLog.deleteMany({
        grnId: iir.grnId,
        productId: iir.itemId
      }).session(session);

      var createdInventoryLogs = [];
    }

    // UPDATE IIR approval status
    iir.approvalStatus = 'approved';
    iir.approvedById = approvedById || userId;
    iir.approvedAt = new Date();
    iir.updatedAt = new Date();
    await iir.save({session});

    // COMMIT TRANSACTION
    await session.commitTransaction();
    session.endSession();

    // POPULATE AFTER COMMIT
    const populatedIIR = await Iir.findById(iir._id)
      .populate("billFrom", "firstName lastName email companyName siteLogo address city state")
      .populate("billTo", "firstName lastName email phone gst profileImage")
      .populate("userId", "firstName lastName")
      .populate("approvedById", "firstName lastName");

    return res.status(200).json({
      success: true,
      message: "IIR approved and inventory updated successfully",
      data: {
        iir: populatedIIR,
        inventoryLogs: createdInventoryLogs,
        inventoryUpdated: iir.lotStatus !== 'rejected'
      }
    });

  } catch (err) {
    try {
      if (session.inTransaction()) {
        await session.abortTransaction();
      }
    } catch (abortError) {
      console.error("Abort error:", abortError);
    }

    session.endSession();

    console.error("Error in approveIir:", err);

    return res.status(500).json({
      success: false,
      message: "Error approving IIR",
      error: err.message
    });
  }
};

const getIirByGrnOrItemId = async (req, res) => {
  try {

    const {grnId} = req.params;
    const {itemId} = req.query;

    if (!grnId) {
      return res.status(400).json({
        success: false,
        message: "GRN ID is required",
      });
    }

    // Try to find GRN by purchaseId first
    const grn = await Grn.findById(grnId)
      .populate("vendorId", "firstName lastName email phone")
      .populate("userId", "firstName lastName email")
      .populate("billFrom", "firstName lastName email profileImage phone address")
      .populate('billTo', 'supplier_name supplier_email supplier_phone supplier_address supplier_gst fc_id profileImage')

    if (!grn) {
      return res.status(404).json({
        success: false,
        message: "Neither GRN nor Purchase found for the given ID",
      });
    }

    const baseUrl = `${req.protocol}://${req.get("host")}/`;

    // Vendor details
    const vendorDetails = grn.vendorId
      ? {
        id: grn.vendorId._id,
        name: `${grn.vendorId.firstName || ""} ${grn.vendorId.lastName || ""}`.trim(),
        email: grn.vendorId.email || null,
        phone: grn.vendorId.phone || null,
      }
      : null;

    // User details
    const userDetails = grn.userId
      ? {
        id: grn.userId._id,
        name: `${grn.userId.firstName || ""} ${grn.userId.lastName || ""}`.trim(),
        email: grn.userId.email || null,
      }
      : null;

    // BillFrom details
    const billFromDetails = grn.billFrom
      ? {
        id: grn.billFrom._id,
        name: `${grn.billFrom.firstName || ""} ${grn.billFrom.lastName || ""}`.trim(),
        email: grn.billFrom.email || null,
        phone: grn.billFrom.phone || null,
        address: grn.billFrom.address || null,
        profileImage: grn.billFrom.profileImage
          ? `${baseUrl}${grn.billFrom.profileImage.replace(/\\/g, "/")}`
          : "",
      }
      : null;

    // BillTo details
    const billToDetails = grn.billTo
      ? {
        id: grn.billTo._id,
        supplier_name: grn.billTo.supplier_name || null,
        supplier_email: grn.billTo.supplier_email || null,
        supplier_phone: grn.billTo.supplier_phone || null,
        supplier_address: grn.billTo.supplier_address || null,
        supplier_gst: grn.billTo.supplier_gst || null,
        fc_id: grn.billTo.fc_id || null,
        profileImage: getImageUrl(grn.billTo.profileImage) || ""
      }
      : null;

    // Fetch IIR (Per Item)
    let iirData = null;

    if (itemId) {
      iirData = await Iir.findOne({
        grnId: grnId,
        itemId: itemId
      });
    }

    // Filter Only Requested Item
    const selectedItems = itemId
      ? grn.items.filter(
        (item) => item.id.toString() === itemId
      )
      : grn.items;

    if (itemId && selectedItems.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Item not found in this GRN",
      });
    }

    // Convert string ids → ObjectId
    const itemObjectIds = selectedItems
      .filter((i) => mongoose.Types.ObjectId.isValid(i.id))
      .map((i) =>
        mongoose.Types.ObjectId.createFromHexString(i.id)
      );

    // Fetch master item data (ONLY required fields)
    const products = await Product.find(
      {_id: {$in: itemObjectIds}},
      "code description manufacturing_code dimentional_data visual_inspection_paramters"
    );

    // Create lookup map
    const productMap = {};
    products.forEach(p => {
      productMap[p._id.toString()] = p;
    });

    // Items
    const formattedItems = selectedItems.map(item => {
      const product = productMap[item.id];

      return {
        id: item.id,
        name: item.name,
        unit: item.unit,
        qty: item.qty,
        qtyReceived: item.qtyReceived,
        code: product?.code || null,
        description: product?.description || null,
        manufacturing_code: product?.manufacturing_code || null,
        dimentional_data: product?.dimentional_data || [],
        visual_inspection_paramters: product?.visual_inspection_paramters || [],
      };
    });

    // Prepare response data
    const responseData = {
      grnId: grn._id,
      purchaseId: grn.purchaseId,
      purchaseOrderId: grn.purchaseOrderId,
      vendor: vendorDetails,
      user: userDetails,
      purchaseDate: grn.purchaseDate,
      referenceNo: grn.referenceNo,
      status: grn.status,

      items: formattedItems,

      grnNumber: grn.grnNumber || null,
      grnDate: grn.grnDate || null,
      billOfEntry: grn.billOfEntry,
      invoiceNumber: grn.invoiceNumber,
      traceability: grn.traceability,

      billFrom: billFromDetails,
      billTo: billToDetails,

      createdAt: grn.createdAt,
      updatedAt: grn.updatedAt,

      iir: iirData
        ? {
          iirId: iirData._id,
          iirNumber: iirData.iirNumber,
          iirDate: iirData.iirDate,
          testReportReceived: iirData.testReportReceived,
          isRohsApplication: iirData.isRohsApplication,
          variableSample: iirData.variableSample,
          attributeSample: iirData.attributeSample,
          subAssembliesChecked: iirData.subAssembliesChecked,
          subAssembliesAvlb: iirData.subAssembliesAvlb,
          lotStatus: iirData.lotStatus,
          acceptedQty: iirData.acceptedQty,
          rejectedQty: iirData.rejectedQty,
          iirRemarks: iirData.iirRemarks,
          visualInspections: iirData.visualInspections,
          dimensionalSamples: iirData.dimensionalSamples,
          instruments: iirData.instruments,
          instNo: iirData.instNo,
          note: iirData.note || "If any material is approved under deviation get the approval from MR or customer"
        }
        : {iirNumber: 0}, // Dummy value
    };

    res.status(200).json({
      success: true,
      message: `GRN retrieved successfully`,
      data: responseData,
    });
  } catch (err) {
    console.error("Get GRN by ID error:", err);
    res.status(500).json({
      success: false,
      message: "Error retrieving data",
      error: err.message,
    });
  }
};

const viewIirByGrnAndItem = async (req, res) => {
  try {

    const {grnId} = req.params;
    const {itemId} = req.query;

    if (!grnId || !itemId) {
      return res.status(400).json({
        success: false,
        message: "GRN and Item ID is required",
      });
    }

    // Try to find GRN by purchaseId first
    const grn = await Grn.findById(grnId)
      .populate("vendorId", "firstName lastName email phone")
      .populate("userId", "firstName lastName email")
      .populate("billFrom", "firstName lastName email profileImage phone address")
      .populate('billTo', 'supplier_name supplier_email supplier_phone supplier_address supplier_gst fc_id profileImage')

    if (!grn) {
      return res.status(404).json({
        success: false,
        message: "Neither GRN nor Purchase found for the given ID",
      });
    }

    const baseUrl = `${req.protocol}://${req.get("host")}/`;

    // Vendor details
    const vendorDetails = grn.vendorId
      ? {
        id: grn.vendorId._id,
        name: `${grn.vendorId.firstName || ""} ${grn.vendorId.lastName || ""}`.trim(),
        email: grn.vendorId.email || null,
        phone: grn.vendorId.phone || null,
      }
      : null;

    // User details
    const userDetails = grn.userId
      ? {
        id: grn.userId._id,
        name: `${grn.userId.firstName || ""} ${grn.userId.lastName || ""}`.trim(),
        email: grn.userId.email || null,
      }
      : null;

    // BillFrom details
    const billFromDetails = grn.billFrom
      ? {
        id: grn.billFrom._id,
        name: `${grn.billFrom.firstName || ""} ${grn.billFrom.lastName || ""}`.trim(),
        email: grn.billFrom.email || null,
        phone: grn.billFrom.phone || null,
        address: grn.billFrom.address || null,
        profileImage: grn.billFrom.profileImage
          ? `${baseUrl}${grn.billFrom.profileImage.replace(/\\/g, "/")}`
          : "",
      }
      : null;

    // BillTo details
    const billToDetails = grn.billTo
      ? {
        id: grn.billTo._id,
        name: `${grn.billTo.firstName || ""} ${grn.billTo.lastName || ""}`.trim(),
        supplier_name: grn.billTo.supplier_name || null,
        supplier_email: grn.billTo.supplier_email || null,
        supplier_phone: grn.billTo.supplier_phone || null,
        supplier_address: grn.billTo.supplier_address || null,
        supplier_gst: grn.billTo.supplier_gst || null,
        fc_id: grn.billTo.fc_id || null,
        profileImage: getImageUrl(grn.billTo.profileImage) || ""
      }
      : null;

    // Fetch IIR (Per Item)
    const iirData = await Iir.findOne({
      grnId: grnId,
      itemId: itemId
    })
      .populate("createdById", "firstName lastName")
      .populate("approvedById", "firstName lastName")

    if (!iirData) {
      return res.status(404).json({
        success: false,
        message: "No IIR found for this item",
      });
    }

    // Created By details
    const preparedByDetails = iirData.createdById
      ? {
        id: iirData.createdById._id,
        name: `${iirData.createdById.firstName || ""} ${iirData.createdById.lastName || ""}`.trim(),
      }
      : null;

    // Created By details
    const approvedByDetails = iirData.approvedById
      ? {
        id: iirData.approvedById._id,
        name: `${iirData.approvedById.firstName || ""} ${iirData.approvedById.lastName || ""}`.trim(),
      }
      : null;

    // Filter Only Requested Item
    const selectedItems = itemId
      ? grn.items.filter(
        (item) => item.id.toString() === itemId
      )
      : grn.items;

    if (itemId && selectedItems.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Item not found in this GRN",
      });
    }

    // Convert string ids → ObjectId
    const itemObjectIds = selectedItems
      .filter((i) => mongoose.Types.ObjectId.isValid(i.id))
      .map((i) =>
        mongoose.Types.ObjectId.createFromHexString(i.id)
      );

    // Fetch master item data (ONLY required fields)
    const products = await Product.find(
      {_id: {$in: itemObjectIds}},
      "code description manufacturing_code dimentional_data visual_inspection_paramters supplier_part_number"
    );

    // Create lookup map
    const productMap = {};
    products.forEach(p => {
      productMap[p._id.toString()] = p;
    });

    // Items
    const formattedItems = selectedItems.map(item => {
      const product = productMap[item.id];

      // Create lookup map for IIR visual inspections
      const visualInspectionMap = {};
      iirData.visualInspections.forEach(v => {
        visualInspectionMap[v.parameterId.toString()] = v;
      });

      // Merge product master + IIR data
      const mergedVisualParameters = product?.visual_inspection_paramters?.map(param => {
        const matchedIir = visualInspectionMap[param._id.toString()];

        return {
          id: param._id,
          parameter_check: param.parameter_check,
          specification: param.specification,
          measurement_technique: param.measurement_technique,

          // From IIR
          observation: matchedIir?.observation || "",
          status: matchedIir?.status || "",
          remark: matchedIir?.remark || ""
        };
      }) || [];

      return {
        id: item.id,
        name: item.name,
        unit: item.unit,
        qty: item.qty,
        qtyReceived: item.qtyReceived,
        code: product?.code || null,
        supplier_part_number: product?.supplier_part_number || null,
        description: product?.description || null,
        manufacturing_code: product?.manufacturing_code || null,
        dimentional_data: product?.dimentional_data || [],
        visual_inspection_paramters: mergedVisualParameters,
      };
    });

    // Prepare response data
    const responseData = {
      grnId: grn._id,
      purchaseId: grn.purchaseId,
      purchaseOrderId: grn.purchaseOrderId,
      vendor: vendorDetails,
      user: userDetails,
      purchaseDate: grn.purchaseDate,
      referenceNo: grn.referenceNo,
      status: grn.status,

      items: formattedItems,

      grnNumber: grn.grnNumber || null,
      grnDate: grn.grnDate || null,
      billOfEntry: grn.billOfEntry,
      invoiceNumber: grn.invoiceNumber,
      traceability: grn.traceability,

      billFrom: billFromDetails,
      billTo: billToDetails,

      createdAt: grn.createdAt,
      updatedAt: grn.updatedAt,

      iir: {
        iirId: iirData._id,
        iirNumber: iirData.iirNumber,
        iirDate: iirData.iirDate,
        testReportReceived: iirData.testReportReceived,
        isRohsApplication: iirData.isRohsApplication,
        variableSample: iirData.variableSample,
        attributeSample: iirData.attributeSample,
        subAssembliesChecked: iirData.subAssembliesChecked,
        subAssembliesAvlb: iirData.subAssembliesAvlb,
        lotStatus: iirData.lotStatus,
        acceptedQty: iirData.acceptedQty,
        rejectedQty: iirData.rejectedQty,
        iirRemarks: iirData.iirRemarks,
        visualInspections: iirData.visualInspections,
        dimensionalSamples: iirData.dimensionalSamples,
        instrumentId: iirData.instrumentId,
        instrumentName: iirData.instrumentName,
        instruments: iirData.instruments,
        instNo: iirData.instNo,
        note: iirData.note || "If any material is approved under deviation get the approval from MR or customer",
        preparedBy: preparedByDetails,
        approvedBy: approvedByDetails,
      }
    };

    res.status(200).json({
      success: true,
      message: `GRN retrieved successfully`,
      data: responseData,
    });
  } catch (err) {
    console.error("Get GRN by ID error:", err);
    res.status(500).json({
      success: false,
      message: "Error retrieving data",
      error: err.message,
    });
  }
};

const getAllIirs = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      status,
      search = '',
      vendorId,
      startDate,
      endDate
    } = req.query;

    const skip = (page - 1) * limit;

    // Build query
    const query = {
      isDeleted: false,
      grnNumber: {$exists: true},
      grnApproval:true
    };

    // Add status filter
    if (status && ['pending', 'completed', 'cancelled', 'partially_paid', 'paid'].includes(status)) {
      query.status = status;
    }

    // Add vendor filter
    if (vendorId && mongoose.Types.ObjectId.isValid(vendorId)) {
      query.vendorId = vendorId;
    }

    // Add date range filter
    if (startDate || endDate) {
      query.grnDate = {};

      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        query.grnDate.$gte = start;
      }

      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.grnDate.$lte = end;
      }
    }

    // Add search filter
    if (search) {
      query.$or = [
        {grnNumber: {$regex: search, $options: 'i'}},
        {purchaseOrderId: {$regex: search, $options: 'i'}},
      ];
    }

    // Get total count
    const total = await Grn.countDocuments(query);

    // Build base query
    let grnQuery = Grn.find(query)
      .populate('vendorId', 'firstName lastName email phone')
      .populate('userId', 'firstName lastName email')
      .populate('billFrom', 'firstName lastName email profileImage phone')
      .populate('billTo', 'supplier_name supplier_email supplier_phone supplier_gst fc_id profileImage')
      .populate('createdById', 'firstName lastName')
      .sort({createdAt: -1})
      .skip(skip)
      .limit(Number(limit));

    // Execute query
    const grns = await grnQuery;

    // Get all GRN IDs
    const grnIds = grns.map(g => g._id);

    // Fetch all IIRs for these GRNs
    const iirs = await Iir.find({
      grnId: {$in: grnIds},
      isDeleted: false
    }).select('grnId itemId approvalStatus');

    // Group IIRs by GRN
    const iirMap = {};

    iirs.forEach(iir => {
      const key = iir.grnId.toString();

      if (!iirMap[key]) {
        iirMap[key] = [];
      }

      iirMap[key].push({
        itemId: iir.itemId.toString(),
        approvalStatus: iir.approvalStatus
      });
    });

    const formattedGrns = await Promise.all(grns.map(async (grn) => {

      const grnKey = grn._id.toString();
      const totalProducts = grn.items?.length || 0;
      const grnIirs = iirMap[grnKey] || [];
      const createdIirs = grnIirs.length;

      let finalStatus = "pending";

      if (totalProducts > 0 && createdIirs === totalProducts) {
        finalStatus = "completed";
      } else if (createdIirs > 0) {
        finalStatus = "partial";
      }

      // For approval Status
      const approvedCount = grnIirs.filter(
        iir => iir.approvalStatus === "approved"
      ).length;

      let approvalStatus = "approval pending";

      if (approvedCount === 0) {
        approvalStatus = "approval pending";
      } else if (
        approvedCount === totalProducts &&
        grnIirs.length === totalProducts
      ) {
        approvalStatus = "approved";
      } else {
        approvalStatus = "partially approved";
      }

      const baseUrl = `${req.protocol}://${req.get('host')}/`;

      // Format dates as "dd, MMM yyyy"
      const formatDate = (date) => {
        if (!date) return null;
        const d = new Date(date);
        const day = d.getDate().toString().padStart(2, '0');
        const month = d.toLocaleString('default', {month: 'short'});
        const year = d.getFullYear();
        return `${day}, ${month} ${year}`;
      };

      // Vendor details
      const vendorDetails = grn.vendorId ? {
        id: grn.vendorId._id,
        name: `${grn.vendorId.firstName || ''} ${grn.vendorId.lastName || ''}`.trim(),
        email: grn.vendorId.email || null,
        phone: grn.vendorId.phone || null
      } : null;

      // User details (who created the grn)
      const userDetails = grn.userId ? {
        id: grn.userId._id,
        name: `${grn.userId.firstName || ''} ${grn.userId.lastName || ''}`.trim(),
        email: grn.userId.email || null
      } : null;

      // BillFrom details
      const billFromDetails = grn.billFrom ? {
        id: grn.billFrom._id,
        name: `${grn.billFrom.firstName || ''} ${grn.billFrom.lastName || ''}`.trim(),
        email: grn.billFrom.email || null,
        phone: grn.billFrom.phone || null,
        profileImage: grn.billFrom.profileImage
          ? `${baseUrl}${grn.billFrom.profileImage.replace(/\\/g, '/')}`
          : ''
      } : null;

      // BillTo details
      const billToDetails = grn.billTo ? {
        id: grn.billTo._id,
        supplier_name: grn.billTo.supplier_name || null,
        supplier_email: grn.billTo.supplier_email || null,
        supplier_phone: grn.billTo.supplier_phone || null,
        profileImage: getImageUrl(grn.billTo.profileImage) || ""
      } : null;

      return {
        id: grn._id,
        purchaseId: grn.purchaseId,
        purchaseOrderId: grn.purchaseOrderId,
        vendor: vendorDetails,
        user: userDetails,
        purchaseDate: formatDate(grn.purchaseDate),
        dueDate: formatDate(grn.dueDate),
        referenceNo: grn.referenceNo,
        items: grn.items || [],
        itemsCount: grn.items.length,
        iirStatusFlag: finalStatus,

        approvalStatus,
        iirs: grnIirs,

        grnNumber: grn.grnNumber,
        grnDate: grn.grnDate,
        billFrom: billFromDetails,
        billTo: billToDetails,
        createdBy: grn.createdById ? {
          id: grn.createdById._id,
          name: `${grn.createdById.firstName || ''} ${grn.createdById.lastName || ''}`.trim()
        } : null,
        createdAt: formatDate(grn.createdAt),
        updatedAt: formatDate(grn.updatedAt)
      };
    }));

    res.status(200).json({
      success: true,
      message: 'Grn retrieved successfully',
      data: {
        purchases: formattedGrns,
        pagination: {
          total,
          page: Number(page),
          limit: Number(limit),
          totalPages: Math.ceil(total / limit)
        }
      }
    });

  } catch (err) {
    console.error('Get all grn error:', err);
    res.status(500).json({
      message: 'Error fetching grn',
      error: err.message
    });
  }
};

const getIirsforApproval = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      vendorId,
      startDate,
      endDate,
    } = req.query;

    const skip = (Number(page) - 1) * Number(limit);

    const query = {
      isDeleted: false,
      approvalStatus: "pending"
    };

    // Vendor Filter
    if (vendorId && mongoose.Types.ObjectId.isValid(vendorId)) {
      query.vendorId = vendorId;
    }

    // Date Filter
    if (startDate || endDate) {
      query.iirDate = {};

      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        query.iirDate.$gte = start;
      }

      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.iirDate.$lte = end;
      }
    }

    // Search
    if (search) {
      query.$or = [
        {iirNumber: {$regex: search, $options: "i"}},
        {purchaseOrderId: {$regex: search, $options: "i"}},
        {referenceNo: {$regex: search, $options: "i"}},
      ];
    }

    const total = await Iir.countDocuments(query);

    const iirs = await Iir.find(query)
      .populate("vendorId", "firstName lastName email phone")
      .populate("userId", "firstName lastName email")
      .populate("billFrom", "firstName lastName email phone profileImage")
      .populate(
        "billTo",
        "supplier_name supplier_email supplier_phone supplier_gst profileImage"
      )
      .populate("createdById", "firstName lastName")
      .populate("approvedById", "firstName lastName")
      .populate("grnId", "grnNumber grnDate")
      .populate("itemId", "productName productCode name")
      .sort({createdAt: -1})
      .skip(skip)
      .limit(Number(limit));

    const formatDate = (date) => {
      if (!date) return null;

      const d = new Date(date);

      return `${String(d.getDate()).padStart(2, "0")}, ${d.toLocaleString(
        "default",
        {month: "short"}
      )} ${d.getFullYear()}`;
    };

    const baseUrl = `${req.protocol}://${req.get("host")}/`;

    const formattedIirs = iirs.map((iir) => ({
      id: iir._id,
      purchaseId: iir.purchaseId,
      purchaseOrderId: iir.purchaseOrderId,
      iirNumber: iir.iirNumber,
      iirDate: formatDate(iir.iirDate),

      grn: iir.grnId
        ? {
          id: iir.grnId._id,
          grnNumber: iir.grnId.grnNumber,
          grnDate: formatDate(iir.grnId.grnDate),
        }
        : null,

      product: iir.itemId,

      vendor: iir.vendorId
        ? {
          id: iir.vendorId._id,
          name: `${iir.vendorId.firstName || ""} ${iir.vendorId.lastName || ""
            }`.trim(),
          email: iir.vendorId.email,
          phone: iir.vendorId.phone,
        }
        : null,

      user: iir.userId
        ? {
          id: iir.userId._id,
          name: `${iir.userId.firstName || ""} ${iir.userId.lastName || ""
            }`.trim(),
        }
        : null,

      billFrom: iir.billFrom
        ? {
          id: iir.billFrom._id,
          name: `${iir.billFrom.firstName || ""} ${iir.billFrom.lastName || ""
            }`.trim(),
          profileImage: iir.billFrom.profileImage
            ? `${baseUrl}${iir.billFrom.profileImage.replace(/\\/g, "/")}`
            : "",
        }
        : null,

      billTo: iir.billTo
        ? {
          id: iir.billTo._id,
          supplier_name: iir.billTo.supplier_name,
          supplier_email: iir.billTo.supplier_email,
          supplier_phone: iir.billTo.supplier_phone,
          profileImage: iir.billTo.profileImage,
        }
        : null,

      approvalStatus: iir.approvalStatus,
      lotStatus: iir.lotStatus,
      acceptedQty: iir.acceptedQty,
      rejectedQty: iir.rejectedQty,
      testReportReceived: iir.testReportReceived,
      isRohsApplication: iir.isRohsApplication,

      approvedBy: iir.approvedById
        ? `${iir.approvedById.firstName} ${iir.approvedById.lastName}`
        : null,

      approvedAt: formatDate(iir.approvedAt),

      createdBy: iir.createdById
        ? `${iir.createdById.firstName} ${iir.createdById.lastName}`
        : null,

      createdAt: formatDate(iir.createdAt),
      updatedAt: formatDate(iir.updatedAt),
    }));

    res.status(200).json({
      success: true,
      message: "IIRs retrieved successfully",
      data: {
        iirs: formattedIirs,
        pagination: {
          total,
          page: Number(page),
          limit: Number(limit),
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      success: false,
      message: "Error fetching IIRs",
      error: err.message,
    });
  }
};

const downloadIirReport = async (req, res) => {
  try {
    const {
      status,
      vendorId,
      startDate,
      endDate,
      search = '',
      lotStatus,
      testReportReceived,
      isRohsApplication
    } = req.query;

    // Build query for IIRs
    const query = {
      isDeleted: false
    };

    // Add date range filter (using iirDate)
    if (startDate || endDate) {
      query.iirDate = {};

      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        query.iirDate.$gte = start;
      }

      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.iirDate.$lte = end;
      }
    }

    // Add search filter
    if (search) {
      query.$or = [
        {iirNumber: {$regex: search, $options: 'i'}},
        {purchaseOrderId: {$regex: search, $options: 'i'}},
      ];
    }

    // Add lot status filter
    if (lotStatus && ['accepted', 'rejected', 'deviation'].includes(lotStatus)) {
      query.lotStatus = lotStatus;
    }

    // Add test report received filter
    if (testReportReceived) {
      query.testReportReceived = testReportReceived === 'true';
    }

    // Add ROHS application filter
    if (isRohsApplication) {
      query.isRohsApplication = isRohsApplication === 'true';
    }

    // Get ALL iirs with population
    const iirs = await Iir.find(query)
      .populate('billFrom', 'firstName lastName email companyName')
      .populate('billTo', 'supplier_name supplier_email supplier_phone supplier_address supplier_gst fc_id')
      .populate('userId', 'firstName lastName email')
      .populate('grnId', 'grnNumber')
      .populate('itemId', 'name code category unit')
      .populate('instrumentId', 'name model serialNo')
      .sort({createdAt: -1});

    // If vendor filter is applied, filter iirs by vendor
    let filteredIirs = iirs;

    // Create Excel workbook
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('IIRs Report');

    // Add headers
    worksheet.columns = [
      {header: 'IIR Number', key: 'iirNumber', width: 15},
      {header: 'IIR Date', key: 'iirDate', width: 15},
      {header: 'GRN Number', key: 'grnNumber', width: 20},
      {header: 'Purchase Order ID', key: 'purchaseOrderId', width: 20},
      // { header: 'Vendor Name', key: 'vendorName', width: 25 },
      // { header: 'Vendor Email', key: 'vendorEmail', width: 25 },
      // { header: 'Vendor Phone', key: 'vendorPhone', width: 15 },
      {header: 'Product Name', key: 'productName', width: 25},
      {header: 'Product Code', key: 'productCode', width: 15},
      // { header: 'Product Category', key: 'productCategory', width: 15 },
      // { header: 'Bill From', key: 'billFrom', width: 20 },
      // { header: 'Bill To', key: 'billTo', width: 20 },
      {header: 'Lot Status', key: 'lotStatus', width: 12},
      {header: 'Accepted Qty', key: 'acceptedQty', width: 12},
      {header: 'Rejected Qty', key: 'rejectedQty', width: 12},
      {header: 'Test Report Received', key: 'testReportReceived', width: 15},
      {header: 'ROHS Application', key: 'isRohsApplication', width: 15},
      {header: 'Variable Sample', key: 'variableSample', width: 12},
      {header: 'Attribute Sample', key: 'attributeSample', width: 12},
      {header: 'Sub Assemblies Available', key: 'subAssembliesAvlb', width: 18},
      {header: 'Sub Assemblies Checked', key: 'subAssembliesChecked', width: 18},
      {header: 'Instrument Name', key: 'instrumentName', width: 20},
      {header: 'Instrument No', key: 'instNo', width: 15},
      {header: 'Remarks', key: 'iirRemarks', width: 30},
      {header: 'Note', key: 'note', width: 30},
      {header: 'Created By', key: 'createdBy', width: 20},
      // { header: 'Created At', key: 'createdAt', width: 15 },
    ];

    // Format date function
    const formatDate = (date) => {
      if (!date) return '';
      const d = new Date(date);
      return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
    };

    // Format date for Excel display (dd, MMM yyyy)
    const formatDateForDisplay = (date) => {
      if (!date) return '';
      const d = new Date(date);
      const day = d.getDate().toString().padStart(2, '0');
      const month = d.toLocaleString('default', {month: 'short'});
      const year = d.getFullYear();
      return `${day}, ${month} ${year}`;
    };

    // Process each IIR and add to worksheet
    filteredIirs.forEach(iir => {
      // Format names
      const vendorName = iir.grnId?.vendorId
        ? `${iir.grnId.vendorId.firstName || ''} ${iir.grnId.vendorId.lastName || ''}`.trim() || iir.grnId.vendorId.companyName || 'N/A'
        : 'N/A';

      const billFromName = iir.billFrom
        ? `${iir.billFrom.firstName || ''} ${iir.billFrom.lastName || ''}`.trim() || iir.billFrom.companyName || 'N/A'
        : 'N/A';

      const billToName = iir.billTo
        ? `${iir.billTo.firstName || ''} ${iir.billTo.lastName || ''}`.trim() || 'N/A'
        : 'N/A';

      const createdByName = iir.userId
        ? `${iir.userId.firstName || ''} ${iir.userId.lastName || ''}`.trim()
        : 'N/A';

      const productName = iir.itemId?.name || 'N/A';
      const productCode = iir.itemId?.code || 'N/A';
      const productCategory = iir.itemId?.category || 'N/A';

      // Format boolean values
      const testReportReceived = iir.testReportReceived ? 'Yes' : 'No';
      const isRohsApplication = iir.isRohsApplication ? 'Yes' : 'No';
      const subAssembliesChecked = iir.subAssembliesChecked ? 'Yes' : 'No';

      // Capitalize lot status
      const lotStatus = iir.lotStatus
        ? iir.lotStatus.charAt(0).toUpperCase() + iir.lotStatus.slice(1)
        : 'N/A';

      worksheet.addRow({
        iirNumber: iir.iirNumber || 'N/A',
        iirDate: formatDateForDisplay(iir.iirDate),
        grnNumber: iir.grnId?.grnNumber || 'N/A',
        purchaseOrderId: iir.purchaseOrderId || 'N/A',
        // vendorName: vendorName,
        // vendorEmail: iir.grnId?.vendorId?.email || 'N/A',
        // vendorPhone: iir.grnId?.vendorId?.phone || 'N/A',
        productName: productName,
        productCode: productCode,
        // productCategory: productCategory,
        // billFrom: billFromName,
        // billTo: billToName,
        lotStatus: lotStatus,
        acceptedQty: iir.acceptedQty || 0,
        rejectedQty: iir.rejectedQty || 0,
        testReportReceived: testReportReceived,
        isRohsApplication: isRohsApplication,
        variableSample: iir.variableSample || 0,
        attributeSample: iir.attributeSample || 0,
        subAssembliesAvlb: iir.subAssembliesAvlb || 0,
        subAssembliesChecked: subAssembliesChecked,
        instrumentName: iir.instrumentName || iir.instrumentId?.name || 'N/A',
        instNo: iir.instNo || 'N/A',
        iirRemarks: iir.iirRemarks || '',
        note: iir.note || '',
        createdBy: createdByName,
        // createdAt: formatDateForDisplay(iir.createdAt),
      });
    });

    // Style the header row
    worksheet.getRow(1).font = {bold: true};
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: {argb: 'FFE0E0E0'} // Gray header
    };
    // worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }; // White text

    // Apply text wrapping and styling to all rows
    for (let i = 2; i <= worksheet.rowCount; i++) {
      const row = worksheet.getRow(i);

      // Apply wrapping to remarks and note columns
      const remarksCell = row.getCell(18); // Remarks column
      remarksCell.alignment = {
        wrapText: true,
        vertical: 'top',
        horizontal: 'left'
      };

      const noteCell = row.getCell(19); // Note column
      noteCell.alignment = {
        wrapText: true,
        vertical: 'top',
        horizontal: 'left'
      };

      // Center align specific columns
      [7, 8, 9, 10, 11, 12, 13, 14].forEach(colIndex => { // Status and count columns
        const cell = row.getCell(colIndex);
        cell.alignment = {
          vertical: 'middle',
          horizontal: 'center'
        };
      });

      // Auto-adjust row height
      row.height = undefined;
    }

    // Style the header row alignment
    worksheet.getRow(1).eachCell(cell => {
      cell.alignment = {
        vertical: 'middle',
        horizontal: 'center',
        wrapText: true
      };
      cell.border = {
        bottom: {style: 'thin'},
        top: {style: 'thin'},
        left: {style: 'thin'},
        right: {style: 'thin'}
      };
    });

    // Add borders to all cells
    for (let i = 1; i <= worksheet.rowCount; i++) {
      const row = worksheet.getRow(i);
      row.eachCell(cell => {
        cell.border = {
          top: {style: 'thin'},
          left: {style: 'thin'},
          bottom: {style: 'thin'},
          right: {style: 'thin'}
        };
      });
    }

    // Auto-filter for better data viewing
    worksheet.autoFilter = {
      from: 'A1',
      to: `AA${worksheet.rowCount}`
    };

    // Set response headers for Excel download
    const dateStr = formatDate(new Date()).replace(/\//g, '-');
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=iirs-report-${dateStr}.xlsx`
    );

    // Write to response
    await workbook.xlsx.write(res);
    res.end();

  } catch (err) {
    console.error('Download IIR report error:', err);
    res.status(500).json({
      message: 'Error generating IIR report',
      error: err.message
    });
  }
};

const getGrnBreakDown = async (req, res) => {
  try {
    const {grnId, itemId} = req.query;


    if (!grnId || !itemId) {
      return res.status(400).json({
        success: false,
        message: "grnId and itemId are required",
      });
    }

    const grnData = await Grn.findById(grnId);

    // console.log("GRN Data:", grnData);

    if (!grnData) {
      return res.status(404).json({
        success: false,
        message: "GRN not found",
      });
    }

    const breakdown = grnData.breakdown.filter(
      item => item.productId === itemId
    );

    if (!breakdown) {
      return res.status(404).json({
        success: false,
        message: "Breakdown not found for this product",
      });
    }

    return res.status(200).json({
      success: true,
      data: breakdown,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
};

module.exports = {
  updateIir,
  approveIir,
  getIirByGrnOrItemId,
  viewIirByGrnAndItem,
  getAllIirs,
  getIirsforApproval,
  downloadIirReport,
  getGrnBreakDown
};
