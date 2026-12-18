const mongoose = require('mongoose');
const PettyCash = require('@models/PettyCash');
const PettyCashTransaction = require('@models/PettyCashTransaction');
const BankDetail = require('@models/BankDetail');
const BankTransaction = require('@models/BankTransaction');
const dayjs = require('dayjs');
const ExcelJS = require('exceljs');

const createPettyCash = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    let {amount, note} = req.body;

    amount = parseFloat(amount);

    if (isNaN(amount) || amount <= 0) {
      await session.abortTransaction();
      session.endSession();

      return res.status(400).json({
        success: false,
        message: "Invalid amount"
      });
    }

    // -------------------------
    // Get/Create Petty Cash
    // -------------------------

    let pettyCash = await PettyCash.findOne({}).session(session);

    const balanceBefore = pettyCash
      ? parseFloat(pettyCash.currentBalance.toString())
      : 0;

    const balanceAfter = balanceBefore + amount;

    if (!pettyCash) {

      pettyCash = new PettyCash({
        openingBalance: amount,
        currentBalance: mongoose.Types.Decimal128.fromString(amount.toString()),
        asOnDate: new Date()
      });

    } else {

      pettyCash.currentBalance =
        mongoose.Types.Decimal128.fromString(balanceAfter.toString());

      pettyCash.asOnDate = new Date();

    }

    await pettyCash.save({session});

    // -------------------------
    // Petty Cash Transaction
    // -------------------------
    const pettyTransaction = new PettyCashTransaction({
      pettyCashId: pettyCash._id,
      transactionDate: new Date(),
      transactionType: "ADD",
      amount: mongoose.Types.Decimal128.fromString(amount.toString()),

      balanceBefore: mongoose.Types.Decimal128.fromString(
        balanceBefore.toString()
      ),

      balanceAfter: mongoose.Types.Decimal128.fromString(
        balanceAfter.toString()
      ),

      remarks: note || "Cash added directly to petty cash",

      relatedType: "PETTY_CASH",

      relatedId: pettyCash._id
    });
    await pettyTransaction.save({session});

    // -------------------------
    // Commit
    // -------------------------

    await session.commitTransaction();
    session.endSession();

    return res.status(201).json({

      success: true,

      message: "Petty cash added successfully",

      data: {
        pettyCash,
        pettyTransaction
      }

    });

  } catch (err) {

    await session.abortTransaction();
    session.endSession();

    console.error("Petty Cash Error:", err);

    return res.status(500).json({

      success: false,

      message: "Error creating petty cash",

      error: err.message

    });

  }
};


const listPettyCash = async (req, res) => {
  try {
    // Fetch the petty cash record (only one)
    const pettyCash = await PettyCash.findOne({isDeleted: false});
    if (!pettyCash) {
      return res.status(200).json({
        success: true,
        message: 'No petty cash found',
        data: {pettyCash: null}
      });
    }

    // Transform petty cash data
    const pettyCashData = {
      id: pettyCash._id,
      openingBalance: parseFloat(pettyCash.openingBalance?.toString() || '0'),
      currentBalance: parseFloat(pettyCash.currentBalance?.toString() || '0'),
      asOnDate: pettyCash.asOnDate,
      createdAt: pettyCash.createdAt,
      updatedAt: pettyCash.updatedAt
    };

    res.status(200).json({
      success: true,
      message: 'Petty cash details fetched successfully',
      data: {
        pettyCash: pettyCashData
      }
    });

  } catch (err) {
    console.error('List petty cash error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching petty cash details',
      error: err.message
    });
  }
};

const returnPettyCash = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const {amount, note} = req.body;

    if (!amount) {
      return res.status(400).json({
        success: false,
        message: 'Amount is required',
      });
    }

    // Fetch petty cash (only one record)
    const pettyCash = await PettyCash.findOne({}).session(session);
    if (!pettyCash) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({success: false, message: 'Petty cash not found'});
    }

    const pettyBalanceBefore = parseFloat(pettyCash.currentBalance.toString());
    const returnAmount = parseFloat(amount);

    if (isNaN(returnAmount) || returnAmount <= 0) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({
        success: false,
        message: 'Invalid amount',
      });
    }

    if (pettyBalanceBefore < returnAmount) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({
        success: false,
        message: 'Insufficient petty cash balance',
      });
    }

    // Calculate balance after
    const pettyBalanceAfter = pettyBalanceBefore - returnAmount;

    // Create petty cash transaction (RETURN)
    const pettyTransaction = new PettyCashTransaction({
      pettyCashId: pettyCash._id,
      transactionDate: new Date(),
      transactionType: 'RETURN',
      amount: mongoose.Types.Decimal128.fromString(returnAmount.toString()),
      balanceBefore: mongoose.Types.Decimal128.fromString(pettyBalanceBefore.toString()),
      balanceAfter: mongoose.Types.Decimal128.fromString(pettyBalanceAfter.toString()),
      remarks: note || 'Cash removed directly from petty cash',
      relatedType: 'PETTY_CASH',
      relatedId: pettyCash._id,
    });
    await pettyTransaction.save({session});

    // Update petty cash balance
    pettyCash.currentBalance = mongoose.Types.Decimal128.fromString(pettyBalanceAfter.toString());
    pettyCash.asOnDate = new Date();
    await pettyCash.save({session});

    await session.commitTransaction();
    session.endSession();

    res.status(200).json({
      success: true,
      message: 'Petty cash returned successfully',
      data: {
        pettyCash,
        pettyTransaction,
      },
    });
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    console.error('Petty cash return error:', err);
    res.status(500).json({
      success: false,
      message: 'Error returning petty cash',
      error: err.message,
    });
  }
};

const listPettyCashTransactions = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      transactionType,
      relatedType,
      startDate,
      endDate,
    } = req.query;

    const skip = (page - 1) * limit;

    // Base match query
    const matchQuery = {isDeleted: false};

    if (transactionType && ["ADD", "SPEND", "RETURN"].includes(transactionType)) {
      matchQuery.transactionType = transactionType;
    }

    if (
      relatedType &&
      ["BANK", "PETTY_CASH", "SUPPLIER_PAYMENT", "EXPENSE"].includes(relatedType)
    ) {
      matchQuery.relatedType = relatedType;
    }

    // Add date range filter
    if (startDate || endDate) {
      matchQuery.transactionDate = {};

      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        matchQuery.transactionDate.$gte = start;
      }

      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        matchQuery.transactionDate.$lte = end;
      }
    }

    // Search filter
    if (search) {
      matchQuery.$or = [
        {transactionType: {$regex: search, $options: "i"}},
        {relatedType: {$regex: search, $options: "i"}},
        {remarks: {$regex: search, $options: "i"}},
      ];
    }

    // Count total for pagination
    const total = await PettyCashTransaction.countDocuments(matchQuery);

    // Aggregation pipeline - Simplified
    const transactions = await PettyCashTransaction.aggregate([
      {$match: matchQuery},
      {$sort: {transactionDate: -1}},
      {$skip: skip},
      {$limit: Number(limit)},

      // Lookup BankTransaction only for BANK relatedType
      {
        $lookup: {
          from: "banktransactions",
          let: {relatedId: "$relatedId", relatedType: "$relatedType"},
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    {$eq: ["$_id", "$$relatedId"]},
                    {$eq: ["$$relatedType", "BANK"]}
                  ]
                }
              }
            }
          ],
          as: "bankTransaction",
        },
      },
      {$unwind: {path: "$bankTransaction", preserveNullAndEmptyArrays: true}},

      // Lookup BankDetail only for BANK transactions
      {
        $lookup: {
          from: "bankdetails",
          let: {bankAccountId: "$bankTransaction.bankAccountId", relatedType: "$relatedType"},
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    {$eq: ["$_id", "$$bankAccountId"]},
                    {$eq: ["$$relatedType", "BANK"]}
                  ]
                },
                isDeleted: false
              }
            }
          ],
          as: "bankDetail",
        },
      },
      {$unwind: {path: "$bankDetail", preserveNullAndEmptyArrays: true}},

      {
        $lookup: {
          from: "paymentmodes",
          localField: "paymentModeId",
          foreignField: "_id",
          as: "paymentMode"
        }
      },
      {
        $unwind: {
          path: "$paymentMode",
          preserveNullAndEmptyArrays: true
        }
      },


      // Project final fields with simplified logic
      {
        $project: {
          _id: 1,
          pettyCashId: 1,
          transactionDate: 1,
          transactionType: 1,
          amount: {$toDouble: "$amount"},
          balanceBefore: {$toDouble: "$balanceBefore"},
          balanceAfter: {$toDouble: "$balanceAfter"},
          remarks: 1,
          relatedType: 1,
          relatedId: 1,
          createdAt: 1,
          updatedAt: 1,

          // Determine payment mode based on relatedType
          displayPaymentMode: {
            _id: "$paymentMode._id",
            name: "$paymentMode.name",
            slug: "$paymentMode.slug"
          },
          // Determine transaction source/details
          transactionSource: {
            $switch: {
              branches: [
                {
                  case: {$eq: ["$relatedType", "BANK"]},
                  then: {
                    type: "$bankTransaction.type",
                    bankInfo: {
                      bankName: "$bankDetail.bankName",
                      accountHolderName: "$bankDetail.accountHoldername",
                      accountNumber: "$bankDetail.accountNumber",
                      ifscCode: "$bankDetail.IFSCCode"
                    }
                  }
                },
                {
                  case: {
                    $eq: ["$relatedType", "PETTY_CASH"]
                  },
                  then: {
                    type: "CASH",
                    description: "Cash Added"
                  }
                },
                {
                  case: {$eq: ["$relatedType", "EXPENSE"]},
                  then: {
                    type: "EXPENSE_PAYMENT",
                    description: "Expense Payment"
                  }
                },
                {
                  case: {$eq: ["$relatedType", "SUPPLIER_PAYMENT"]},
                  then: {
                    type: "SUPPLIER_PAYMENT",
                    description: "Supplier Payment"
                  }
                }
              ],
              default: {
                type: "OTHER",
                description: "Other Transaction"
              }
            }
          }
        },
      },
    ]);

    // Format response
    const formatted = transactions.map((txn) => ({
      id: txn._id,
      transactionDate: txn.transactionDate,
      transactionType: txn.transactionType,
      relatedType: txn.relatedType,
      amount: txn.amount,
      balanceBefore: txn.balanceBefore,
      balanceAfter: txn.balanceAfter,
      remarks: txn.remarks,
      paymentMode: txn.displayPaymentMode,
      transactionSource: txn.transactionSource,
      createdAt: txn.createdAt,
      updatedAt: txn.updatedAt,
    }));

    res.status(200).json({
      success: true,
      message: "Petty cash transactions fetched successfully",
      data: {
        transactions: formatted,
        pagination: {
          total,
          page: Number(page),
          limit: Number(limit),
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (err) {
    console.error("List petty cash transactions error:", err);
    res.status(500).json({
      success: false,
      message: "Error fetching petty cash transactions",
      error: err.message,
    });
  }
};

const getFinancialSummary = async (req, res) => {
  try {
    // 1️⃣ Get total current balances
    const bankTotals = await BankDetail.aggregate([
      {$match: {isDeleted: false, status: true}},
      {$group: {_id: null, total: {$sum: {$toDecimal: "$currentBalance"}}}}
    ]);

    const pettyTotals = await PettyCash.aggregate([
      {$match: {isDeleted: false}},
      {$group: {_id: null, total: {$sum: {$toDecimal: "$currentBalance"}}}}
    ]);

    const bankCurrentBalance = bankTotals.length ? Number(bankTotals[0].total) : 0;
    const pettyCashCurrentBalance = pettyTotals.length ? Number(pettyTotals[0].total) : 0;

    // 2️⃣ Chart Data: last 30 days
    const today = dayjs();
    const start30 = today.subtract(29, 'day').startOf('day').toDate();

    const bankTx30 = await BankTransaction.aggregate([
      {$match: {isDeleted: false, transactionDate: {$gte: start30}}},
      {
        $group: {
          _id: {$dateToString: {format: "%Y-%m-%d", date: "$transactionDate"}},
          lastBalance: {$last: "$balanceAfter"}
        }
      },
      {$sort: {_id: 1}}
    ]);

    const pettyTx30 = await PettyCashTransaction.aggregate([
      {$match: {isDeleted: false, transactionDate: {$gte: start30}}},
      {
        $group: {
          _id: {$dateToString: {format: "%Y-%m-%d", date: "$transactionDate"}},
          lastBalance: {$last: "$balanceAfter"}
        }
      },
      {$sort: {_id: 1}}
    ]);

    const last30Days = [];
    for (let i = 0; i < 30; i++) {
      const dateObj = today.subtract(29 - i, 'day');
      const dateLabel = dateObj.format('D MMM'); // <-- 25 Sep format
      const bank = bankTx30.find(d => d._id === dateObj.format('YYYY-MM-DD'))?.lastBalance ?? bankCurrentBalance;
      const petty = pettyTx30.find(d => d._id === dateObj.format('YYYY-MM-DD'))?.lastBalance ?? pettyCashCurrentBalance;

      last30Days.push({
        label: dateLabel,
        bank: Number(bank),
        pettyCash: Number(petty)
      });
    }

    // 3️⃣ Chart Data: last 12 months
    const start12 = today.subtract(11, 'month').startOf('month').toDate();

    const bankTx12 = await BankTransaction.aggregate([
      {$match: {isDeleted: false, transactionDate: {$gte: start12}}},
      {
        $group: {
          _id: {
            year: {$year: "$transactionDate"},
            month: {$month: "$transactionDate"}
          },
          lastBalance: {$last: "$balanceAfter"}
        }
      },
      {$sort: {"_id.year": 1, "_id.month": 1}}
    ]);

    const pettyTx12 = await PettyCashTransaction.aggregate([
      {$match: {isDeleted: false, transactionDate: {$gte: start12}}},
      {
        $group: {
          _id: {
            year: {$year: "$transactionDate"},
            month: {$month: "$transactionDate"}
          },
          lastBalance: {$last: "$balanceAfter"}
        }
      },
      {$sort: {"_id.year": 1, "_id.month": 1}}
    ]);

    const last12Months = [];
    for (let i = 0; i < 12; i++) {
      const date = today.subtract(11 - i, 'month');
      const label = date.format('MMM YYYY');
      const month = date.month() + 1;
      const year = date.year();

      const bank = bankTx12.find(d => d._id.year === year && d._id.month === month)?.lastBalance ?? bankCurrentBalance;
      const petty = pettyTx12.find(d => d._id.year === year && d._id.month === month)?.lastBalance ?? pettyCashCurrentBalance;

      last12Months.push({
        label,
        bank: Number(bank),
        pettyCash: Number(petty)
      });
    }

    // ✅ Final Response
    return res.status(200).json({
      success: true,
      data: {
        totals: {
          bankCurrentBalance,
          pettyCashCurrentBalance
        },
        chartData: {
          last30Days,
          last12Months
        }
      }
    });

  } catch (error) {
    console.error('Error in getFinancialSummary:', error);
    return res.status(500).json({
      success: false,
      message: 'Something went wrong.',
      error: error.message
    });
  }
};

const downloadPettyCashReport = async (req, res) => {
  try {
    const {
      search = "",
      transactionType,
      relatedType,
      startDate,
      endDate,
    } = req.query;

    // Base match query
    const matchQuery = {isDeleted: false};

    if (transactionType && ["ADD", "SPEND", "RETURN"].includes(transactionType)) {
      matchQuery.transactionType = transactionType;
    }

    if (relatedType && ["BANK", "SUPPLIER_PAYMENT", "EXPENSE"].includes(relatedType)) {
      matchQuery.relatedType = relatedType;
    }

    // Date filter
    if (startDate || endDate) {
      matchQuery.transactionDate = {};

      if (startDate) {
        matchQuery.transactionDate.$gte = new Date(startDate);
      }

      if (endDate) {
        matchQuery.transactionDate.$lte = new Date(endDate);
      }
    }

    // Search filter
    if (search) {
      matchQuery.$or = [
        {remarks: {$regex: search, $options: "i"}},
      ];
    }

    // Fetch all transactions without pagination
    const transactions = await PettyCashTransaction.aggregate([
      {$match: matchQuery},
      {$sort: {transactionDate: -1}},

      // Lookup BankTransaction only for BANK relatedType
      {
        $lookup: {
          from: "banktransactions",
          let: {relatedId: "$relatedId", relatedType: "$relatedType"},
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    {$eq: ["$_id", "$$relatedId"]},
                    {$eq: ["$$relatedType", "BANK"]}
                  ]
                }
              }
            }
          ],
          as: "bankTransaction",
        },
      },
      {$unwind: {path: "$bankTransaction", preserveNullAndEmptyArrays: true}},

      // Lookup BankDetail only for BANK transactions
      {
        $lookup: {
          from: "bankdetails",
          let: {bankAccountId: "$bankTransaction.bankAccountId", relatedType: "$relatedType"},
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    {$eq: ["$_id", "$$bankAccountId"]},
                    {$eq: ["$$relatedType", "BANK"]}
                  ]
                },
                isDeleted: false
              }
            }
          ],
          as: "bankDetail",
        },
      },
      {$unwind: {path: "$bankDetail", preserveNullAndEmptyArrays: true}},

      // Lookup PaymentMode only for BANK transactions
      {
        $lookup: {
          from: "paymentmodes",
          localField: "bankTransaction.paymentModeId",
          foreignField: "_id",
          as: "paymentMode",
        },
      },
      {$unwind: {path: "$paymentMode", preserveNullAndEmptyArrays: true}},

      // Project final fields
      {
        $project: {
          _id: 1,
          pettyCashId: 1,
          transactionDate: 1,
          transactionType: 1,
          amount: {$toDouble: "$amount"},
          balanceBefore: {$toDouble: "$balanceBefore"},
          balanceAfter: {$toDouble: "$balanceAfter"},
          remarks: 1,
          relatedType: 1,
          relatedId: 1,
          createdAt: 1,
          updatedAt: 1,

          displayPaymentMode: {
            $switch: {
              branches: [
                {
                  case: {$eq: ["$relatedType", "BANK"]},
                  then: {
                    _id: "$paymentMode._id",
                    name: "$paymentMode.name",
                    slug: "$paymentMode.slug"
                  }
                },
                {
                  case: {$eq: ["$relatedType", "EXPENSE"]},
                  then: {
                    name: "Petty Cash",
                    slug: "petty_cash"
                  }
                },
                {
                  case: {$eq: ["$relatedType", "SUPPLIER_PAYMENT"]},
                  then: {
                    name: "Petty Cash",
                    slug: "petty_cash"
                  }
                }
              ],
              default: {
                name: "Unknown",
                slug: "unknown"
              }
            }
          },

          transactionSource: {
            $switch: {
              branches: [
                {
                  case: {$eq: ["$relatedType", "BANK"]},
                  then: {
                    type: "$bankTransaction.type",
                    bankInfo: {
                      bankName: "$bankDetail.bankName",
                      accountHolderName: "$bankDetail.accountHoldername",
                      accountNumber: "$bankDetail.accountNumber",
                      ifscCode: "$bankDetail.IFSCCode"
                    }
                  }
                },
                {
                  case: {$eq: ["$relatedType", "EXPENSE"]},
                  then: {
                    type: "EXPENSE_PAYMENT",
                    description: "Expense Payment"
                  }
                },
                {
                  case: {$eq: ["$relatedType", "SUPPLIER_PAYMENT"]},
                  then: {
                    type: "SUPPLIER_PAYMENT",
                    description: "Supplier Payment"
                  }
                }
              ],
              default: {
                type: "OTHER",
                description: "Other Transaction"
              }
            }
          }
        },
      },
    ]);

    // Helper function to format date
    const formatDate = (date) => {
      if (!date) return '-';
      const d = new Date(date);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    const formatDateTime = (date) => {
      if (!date) return '-';
      const d = new Date(date);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const hours = String(d.getHours()).padStart(2, '0');
      const minutes = String(d.getMinutes()).padStart(2, '0');
      const seconds = String(d.getSeconds()).padStart(2, '0');
      return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
    };

    const getTimestamp = () => {
      const now = new Date();
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const day = String(now.getDate()).padStart(2, '0');
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const seconds = String(now.getSeconds()).padStart(2, '0');
      return `${year}-${month}-${day}_${hours}-${minutes}-${seconds}`;
    };

    // Create workbook and worksheet
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Petty Cash Transactions');

    // Add title
    worksheet.mergeCells('A1:K1');
    const titleCell = worksheet.getCell('A1');
    titleCell.value = 'Petty Cash Transactions Report';
    titleCell.font = {bold: true, size: 16};
    titleCell.alignment = {horizontal: 'center'};

    // Define headers as an array
    const headers = [
      'S.No',
      'Transaction Date',
      'Transaction Type',
      'Amount',
      'Balance Before',
      'Balance After',
      'Related Type',
      'Source Type',
      'Source Details',
      'Remarks',
      'Created At'
    ];

    // Add headers row
    const headerRow = worksheet.addRow(headers);

    // Style the header row
    headerRow.font = {bold: true, size: 11, color: {argb: 'FF000000'}};
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: {argb: 'FFE0E0E0'}
    };
    headerRow.alignment = {vertical: 'middle', horizontal: 'center'};
    headerRow.height = 25;

    // Set column widths
    worksheet.getColumn(1).width = 18;   // S.No
    worksheet.getColumn(2).width = 18;  // Transaction Date
    worksheet.getColumn(3).width = 18;  // Transaction Type
    worksheet.getColumn(4).width = 15;  // Amount
    worksheet.getColumn(5).width = 15;  // Balance Before
    worksheet.getColumn(6).width = 15;  // Balance After
    worksheet.getColumn(7).width = 15;  // Related Type
    worksheet.getColumn(8).width = 18;  // Source Type
    worksheet.getColumn(9).width = 35;  // Source Details
    worksheet.getColumn(10).width = 30; // Remarks
    worksheet.getColumn(11).width = 20; // Created At

    // Apply borders to header row
    headerRow.eachCell((cell) => {
      cell.border = {
        top: {style: 'thin'},
        left: {style: 'thin'},
        bottom: {style: 'thin'},
        right: {style: 'thin'},
      };
    });

    // Add data rows
    let totalAdded = 0;
    let totalSpent = 0;
    let totalReturned = 0;

    transactions.forEach((transaction, index) => {
      // Determine source details based on related type
      let sourceType = '';
      let sourceDetails = '';

      if (transaction.relatedType === 'BANK') {
        sourceType = transaction.transactionSource?.type || '';
        const accountNumber = transaction.transactionSource?.bankInfo?.accountNumber || '';
        const accountHolderName = transaction.transactionSource?.bankInfo?.accountHolderName || '';
        const bankName = transaction.transactionSource?.bankInfo?.bankName || '';
        sourceDetails = `[${accountNumber}] ${accountHolderName} - ${bankName}`;
      } else if (transaction.relatedType === 'EXPENSE') {
        sourceType = 'EXPENSE_PAYMENT';
        sourceDetails = 'Expense Payment';
      } else if (transaction.relatedType === 'SUPPLIER_PAYMENT') {
        sourceType = 'SUPPLIER_PAYMENT';
        sourceDetails = 'Supplier Payment';
      } else {
        sourceType = transaction.transactionSource?.type || 'OTHER';
        sourceDetails = transaction.transactionSource?.description || 'Other Transaction';
      }

      // Format source type for display
      const formattedSourceType = sourceType.toLowerCase().split('_').join('-');

      // Calculate totals
      if (transaction.transactionType === 'ADD') {
        totalAdded += transaction.amount;
      } else if (transaction.transactionType === 'SPEND') {
        totalSpent += transaction.amount;
      } else if (transaction.transactionType === 'RETURN') {
        totalReturned += transaction.amount;
      }

      const row = worksheet.addRow([
        index + 1,
        formatDate(transaction.transactionDate),
        transaction.transactionType,
        transaction.amount,
        transaction.balanceBefore,
        transaction.balanceAfter,
        transaction.relatedType,
        formattedSourceType.toUpperCase(),
        sourceDetails,
        transaction.remarks || '-',
        formatDateTime(transaction.createdAt)
      ]);

      // Color code transaction type
      const typeCell = row.getCell(3);
      if (transaction.transactionType === 'ADD') {
        typeCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: {argb: 'FFC8E6C9'}
        };
        typeCell.font = {color: {argb: 'FF2E7D32'}, bold: true};
      } else if (transaction.transactionType === 'SPEND') {
        typeCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: {argb: 'FFFFCDD2'}
        };
        typeCell.font = {color: {argb: 'FFC62828'}, bold: true};
      } else if (transaction.transactionType === 'RETURN') {
        typeCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: {argb: 'FFFFE0B2'}
        };
        typeCell.font = {color: {argb: 'FFF57C00'}, bold: true};
      }

      // Color code amount based on transaction type
      const amountCell = row.getCell(4);
      if (transaction.transactionType === 'ADD') {
        amountCell.font = {color: {argb: 'FF2E7D32'}, bold: true};
      } else if (transaction.transactionType === 'SPEND') {
        amountCell.font = {color: {argb: 'FFC62828'}, bold: true};
      } else if (transaction.transactionType === 'RETURN') {
        amountCell.font = {color: {argb: 'FFF57C00'}, bold: true};
      }

      // Apply borders to all cells in the row
      row.eachCell((cell) => {
        cell.border = {
          top: {style: 'thin'},
          left: {style: 'thin'},
          bottom: {style: 'thin'},
          right: {style: 'thin'},
        };
        cell.alignment = {vertical: 'middle'};
      });

      // Center align specific columns
      row.getCell(1).alignment = {horizontal: 'center', vertical: 'middle'};
      row.getCell(2).alignment = {horizontal: 'center', vertical: 'middle'};
      row.getCell(3).alignment = {horizontal: 'center', vertical: 'middle'};
      row.getCell(4).alignment = {horizontal: 'right', vertical: 'middle'};
      row.getCell(5).alignment = {horizontal: 'right', vertical: 'middle'};
      row.getCell(6).alignment = {horizontal: 'right', vertical: 'middle'};
      row.getCell(7).alignment = {horizontal: 'center', vertical: 'middle'};
      row.getCell(8).alignment = {horizontal: 'center', vertical: 'middle'};
    });

    // Add summary section
    const summaryStartRow = transactions.length + 4;

    worksheet.mergeCells(`A${summaryStartRow}:C${summaryStartRow}`);
    worksheet.getCell(`A${summaryStartRow}`).value = 'SUMMARY';
    worksheet.getCell(`A${summaryStartRow}`).font = {bold: true, size: 12};
    worksheet.getCell(`A${summaryStartRow}`).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: {argb: 'FFE0E0E0'}
    };

    worksheet.getCell(`A${summaryStartRow + 1}`).value = 'Total Transactions:';
    worksheet.getCell(`B${summaryStartRow + 1}`).value = transactions.length;

    worksheet.getCell(`A${summaryStartRow + 2}`).value = 'Total Added:';
    worksheet.getCell(`B${summaryStartRow + 2}`).value = totalAdded;
    worksheet.getCell(`B${summaryStartRow + 2}`).font = {color: {argb: 'FF2E7D32'}, bold: true};

    worksheet.getCell(`A${summaryStartRow + 3}`).value = 'Total Spent:';
    worksheet.getCell(`B${summaryStartRow + 3}`).value = totalSpent;
    worksheet.getCell(`B${summaryStartRow + 3}`).font = {color: {argb: 'FFC62828'}, bold: true};

    worksheet.getCell(`A${summaryStartRow + 4}`).value = 'Total Returned:';
    worksheet.getCell(`B${summaryStartRow + 4}`).value = totalReturned;
    worksheet.getCell(`B${summaryStartRow + 4}`).font = {color: {argb: 'FFF57C00'}, bold: true};

    const netBalance = totalAdded - totalSpent - totalReturned;
    worksheet.getCell(`A${summaryStartRow + 5}`).value = 'Net Balance Change:';
    worksheet.getCell(`B${summaryStartRow + 5}`).value = netBalance;
    worksheet.getCell(`B${summaryStartRow + 5}`).font = {bold: true};

    if (netBalance >= 0) {
      worksheet.getCell(`B${summaryStartRow + 5}`).font = {color: {argb: 'FF2E7D32'}, bold: true};
    } else {
      worksheet.getCell(`B${summaryStartRow + 5}`).font = {color: {argb: 'FFC62828'}, bold: true};
    }

    // Apply number formatting to amount columns
    worksheet.getColumn(4).numFmt = '"₹"#,##0.00';
    worksheet.getColumn(5).numFmt = '"₹"#,##0.00';
    worksheet.getColumn(6).numFmt = '"₹"#,##0.00';

    // Set response headers
    const filename = `petty_cash_report_${getTimestamp()}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=${filename}`);

    // Write to response
    await workbook.xlsx.write(res);
    res.end();

  } catch (err) {
    console.error("Download petty cash report error:", err);
    res.status(500).json({
      success: false,
      message: "Error generating petty cash report",
      error: err.message,
    });
  }
};

module.exports = {
  createPettyCash,
  listPettyCash,
  returnPettyCash,
  listPettyCashTransactions,
  getFinancialSummary,
  downloadPettyCashReport
};