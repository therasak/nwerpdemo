const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const UnitsController = require('../controllers/UnitsController');
const BrandsController = require('../controllers/BrandsController');
const CategoryController = require('../controllers/CategoryController');
const TaxRateController = require('../controllers/TaxRateController');
const TaxGroupController = require('../controllers/TaxGroupController');
const ProductController = require('../controllers/ProductController');
const SupplierController = require('@controllers/Admin/Purchases/SupplierController');
const purchaseOrderController = require('@controllers/Admin/Purchases/purchaseOrderController');
const debitNoteController = require('@controllers/Admin/Purchases/debitNoteController');
const purchaseController = require('@controllers/Admin/Purchases/purchaseController');
const grnController = require('@controllers/Admin/Purchases/grnController');
const iirController = require('@controllers/Admin/Purchases/iirController');
const sampleMasterController = require('@controllers/sampleMasterController');
const pageFormatController = require('@controllers/pageFormatController');
const qualityTestingController = require('@controllers/Admin/Purchases/qualityTestingController');
const supplierPaymentController = require('@controllers/Admin/Purchases/supplierPaymentController');
const SignatureController = require('../controllers/SignatureController');
const currencyController = require('../controllers/currencyController');
const BankDetailController = require('@controllers/bankDetailController');
const BankDepositController = require('@controllers/bankDepositController');
const CompanySettings = require('@controllers/CompanySettingsController');
const appVersionController = require('@controllers/appVersionController');
const dashboardController = require('@controllers/Admin/dashboardController');
const {uploadCompanyFields, handleUploadError} = require('../middleware/uploadCompanyImages');
const protect = require('../middleware/authMiddleware');
const upload = require('../middleware/upload');
const setup = require('../middleware/setup');
const {uploadSingle, uploadMultiple, uploadToolSingle, uploadToolFields, uploadProductFields} = require('../middleware/uploadProductImages');
const {createUnitValidator, updateUnitValidator} = require('../validators/unitsValidator');
const {createBrandValidator, updateBrandValidator} = require('../validators/brandValidator');
const {createCategoryValidator, updateCategoryValidator} = require('../validators/categoryValidator');
const {createTaxRateValidator, updateTaxRateValidator} = require('../validators/taxRateValidator');
const {createTaxGroupValidator, updateTaxGroupValidator} = require('../validators/taxGroupValidator');
const {createProductValidator, updateProductValidator} = require('../validators/productValidator');
const {updateProfileValidator} = require('../validators/updateProfileValidator');
const {createSupplierValidator} = require('../validators/Admin/Purchases/SupplierVaidator');
const {purchaseOrderValidator, updatePurchaseOrderValidator} = require('../validators/Admin/Purchases/purchaseOrderValidator');
const {supplierPaymentValidator} = require('../validators/Admin/Purchases/supplierPaymentValidator');
const {purchaseValidator} = require('../validators/Admin/Purchases/purchaseValidator');
const {debitNoteValidator} = require('../validators/Admin/Purchases/debitNoteValidator');
const {createSignatureValidator, updateSignatureValidator} = require('../validators/signatureValidator');
const {createCurrencyValidator} = require('../validators/currencyValidator');
const {createBankDetailValidator, updateBankDetailValidator, updateBankDetailStatusValidator} = require('@validators/bankDetailValidator');
const {updateCompanySettingsValidator} = require('@validators/companySettingsValidator');
const {createCustomerValidator} = require('@validators/customerValidator');
const customerController = require('@controllers/customerController');
const localizationController = require('@controllers/localizationController');
const multer = require('multer');
const quotationController = require('@controllers/Admin/Invoice/quotationController');
const {quotationValidator, updateQuotationValidator} = require('../validators/Admin/Invoice/quotationValidator');
const invoiceTemplateController = require('@controllers/invoiceTemplateController');
const {createInvoiceValidator} = require('../validators/Admin/Invoice/invoiceValidator');
const {createCreditNoteValidator} = require('../validators/Admin/Invoice/creditNoteValidator');
const {createDeliveryChallanValidator} = require('../validators/Admin/Invoice/deliveryChallanValidator');
const invoiceController = require('@controllers/Admin/Invoice/invoiceController');
const creditNoteController = require('@controllers/Admin/Invoice/creditNoteController');
const inventoryController = require('@controllers/Admin/Invoice/inventoryController');
const deliveryChallanController = require('@controllers/Admin/Invoice/deliveryChallanController');
const ewayBillController = require('@controllers/Admin/Invoice/ewayBillController');
const emailSettingsController = require('@controllers/emailSettingsController');
const emailTeamplateController = require('@controllers/emailTeamplateController');
const roleController = require('@controllers/roleController');
const permissionController = require('@controllers/permissionController');
const userController = require('@controllers/userController');
const reportController = require('@controllers/reportController');
const accountingReportController = require('@controllers/accountingReportController');
const transactionReportController = require('@controllers/transactionReportController');
const securityController = require('@controllers/securityController');
const pettyCashController = require('@controllers/pettyCashController');
const {createStaffValidator} = require('../validators/staffValidator');
const {createRoleValidator} = require('../validators/roleValidator');
const expenseController = require('@controllers/expenseController');
const assetController = require('@controllers/assetController');
const {createExpenseValidator} = require('../validators/expenseValidator');
const expenseCategoryController = require('../controllers/expenseCategoryController');
const customFieldController = require('../controllers/customFieldController');
const {createCustomFieldValidator, updateCustomFieldValidator} = require('../validators/customFieldValidator');
const customFieldDataTypeController = require('../controllers/customFieldDataTypeController');
const {createCustomFieldDataTypeValidator, updateCustomFieldDataTypeValidator} = require('../validators/customFieldDataTypeValidator');
const routeCardController = require('../controllers/routeCardController')
const einController = require('../controllers/einController')
const PgrnController = require('../controllers/pgrnController')
const toolsAndMachinesController = require('../controllers/toolsAndMachinesController')
const helperController = require('../controllers/helperController');
const voucherController = require('../controllers/voucherController');
const supplierVoucherController = require('../controllers/supplierVoucherController');
const spareController = require('../controllers/spareController');
const sparePurchaseController = require('../controllers/sparePurchaseController')
const mailController =require('../controllers/mailController')

const {createBOM, getBOM, approveBOM, reviewBOM, reReviewBom} = require('../controllers/BomController')
const {createWorkflow, getWorkflow} = require('../controllers/WorkFlowChartController')

const {createInstrument, getInstruments, updateInstrument, deleteInstrument, getRecentInstrumentsWithSearch} = require('../controllers/InstrumentController')
// Sales Order Controller
const {getRawMaterialAvailability, createSaleOrder, getAllSaleOrders, getSaleOrderById, updateSaleOrder, viewSaleOrderById, sendSaleOrderEmailAndUpdateStatus, deleteSaleOrder, getSaleOrderStatus, downloadSaleOrderReport} = require('../controllers/saleOrderController')
// const {generateSpareGrn, getSpareGrnById, getSparePurchaseDetails, getSparePurchaseForGrn, updateSpareGrn, deleteSpareGrn, fetchSpareGrnsByPurchase} = require('../controllers/SpareGrnController')
// MRIN controller
const mrinController = require('../controllers/mrinController');
const finalGoodsController = require('../controllers/FinalGoodsController');
const trashController = require('../controllers/trashController');
const spareGrnController = require('../controllers/spareGrnController')

router.get('/', protect, adminController.dashboard);
router.get('/countries', protect, adminController.getCountries);
router.get('/states/:countryId', protect, adminController.getStates);
router.get('/cities/:stateId', protect, adminController.getCities);
router.get('/country/:id', protect, adminController.getCountryById);
router.get('/state/:id', protect, adminController.getStateById);
router.get('/city/:id', protect, adminController.getCityById);
router.get('/profile', protect, adminController.getProfile);
router.put('/profile', protect, upload.single('profileImage'), updateProfileValidator, adminController.updateProfile);

//Unit routes
router.get('/units', protect, UnitsController.getUnits);
router.post('/units', protect, createUnitValidator, UnitsController.createUnit);
router.get('/units/:id', protect, UnitsController.getUnitById);
router.put('/units/:id', protect, updateUnitValidator, UnitsController.updateUnit);
router.delete('/units/:id', protect, UnitsController.deleteUnit);

//Brand routes
router.get('/brands', protect, BrandsController.getAllBrands);
router.post('/brands', protect, upload.single('brand_image'), createBrandValidator, BrandsController.createBrand);
router.get('/brands/:id', protect, BrandsController.getBrandById);
router.put('/brands/:id', protect, upload.single('brand_image'), updateBrandValidator, BrandsController.updateBrand);
router.delete('/brands/:id', protect, BrandsController.deleteBrand);

//Category routes
router.get('/categories', protect, CategoryController.getAllCategories);
router.post('/categories', protect, upload.single('category_image'), createCategoryValidator, CategoryController.createCategory);
router.get('/categories/:id', protect, CategoryController.getCategoryById);
router.put('/categories/:id', protect, upload.single('category_image'), updateCategoryValidator, CategoryController.updateCategory);
router.delete('/categories/:id', protect, CategoryController.deleteCategory);

// Tax Rate routes
router.get('/tax-rates', protect, TaxRateController.getAllTaxRates);
router.post('/tax-rates', protect, createTaxRateValidator, TaxRateController.createTaxRate);
router.get('/tax-rates/:id', protect, TaxRateController.getTaxRateById);
router.put('/tax-rates/:id', protect, updateTaxRateValidator, TaxRateController.updateTaxRate);
router.delete('/tax-rates/:id', protect, TaxRateController.deleteTaxRate);

//Tax Group routes
router.get('/tax-groups', protect, TaxGroupController.getAllTaxGroups);
router.post('/tax-groups', protect, createTaxGroupValidator, TaxGroupController.createTaxGroup);
router.get('/tax-groups/:id', protect, TaxGroupController.getTaxGroupById);
router.put('/tax-groups/:id', protect, updateTaxGroupValidator, TaxGroupController.updateTaxGroup);
router.delete('/tax-groups/:id', protect, TaxGroupController.deleteTaxGroup);

//Product Routes
router.post('/products', protect, uploadProductFields, handleUploadError, createProductValidator, ProductController.createProduct);
router.get('/products', protect, ProductController.getAllProducts);
router.get('/products/:id', protect, ProductController.getProductById);
router.put('/products/:id', protect, uploadProductFields, updateProductValidator, ProductController.updateProduct);
router.delete('/products/:id', protect, ProductController.deleteProduct);
router.get('/product-categories', protect, ProductController.getAllProductCategories);
router.get('/product-brands', protect, ProductController.getAllProductBrands);
router.get('/product-units', protect, ProductController.getAllUnits);
router.get('/product-taxes', protect, ProductController.getAllTaxGroups);
router.get('/product-inventory-logs/:productId', ProductController.getProductInventoryLog);
router.get('/display-all-products', ProductController.displayProducts);

//suppliers routes
router.post('/suppliers', protect, upload.single('profileImage'), createSupplierValidator, SupplierController.createSupplier);
router.get('/suppliers', protect, SupplierController.listSuppliers);
router.put('/suppliers/:id', protect, upload.single('profileImage'), SupplierController.updateSupplier);
router.delete('/suppliers/:id', protect, SupplierController.deleteSupplier);
router.get('/download-supplier-report', protect, SupplierController.downloadSupplierPurchasesReport);

//debitnote
router.post('/debitnote', protect, upload.single('signatureImage'), debitNoteValidator, debitNoteController.createDebitNote);
router.get('/debitnote', protect, debitNoteController.getAllDebitNotes);
router.put('/debitnote', protect, upload.single('signatureImage'), debitNoteController.createDebitNote);
router.get('/debitnote/:id', protect, debitNoteController.getDebitNoteById);
router.delete('/debitnote/:id', protect, debitNoteController.deleteDebitNote);

//supplierpayment
router.post('/supplierpayments', protect, upload.single('attachment'), supplierPaymentValidator, supplierPaymentController.createSupplierPayment);
router.get('/purchase-for-payment', protect, supplierPaymentController.getAllGrnsForPayment);
router.get('/supplierpayments', protect, supplierPaymentController.listSupplierPayments);
router.put('/supplierpayments/:id', protect, upload.single('attachment'), supplierPaymentController.updateSupplierPayment);
router.delete('/supplierpayments/:id', protect, supplierPaymentController.deleteSupplierPayment);
router.get("/payments-history-purchase/:purchaseId", protect, supplierPaymentController.getPaymentHistoryByPurchaseId);

//purchase
router.post('/purchases', protect, upload.single('signatureImage'), purchaseValidator, purchaseController.createPurchase);
router.put('/purchases/:id', protect, upload.single('signatureImage'), purchaseController.updatePurchase);
router.get('/purchases', protect, purchaseController.getAllPurchases);
router.get('/purchases/:id', protect, purchaseController.getPurchaseById);
router.delete('/purchases/:id', protect, purchaseController.deletePurchase);
router.get('/purchases-minimal', protect, purchaseController.listPurchasesMinimal);
router.get('/grn-payment-pending', protect, purchaseController.listGRNsPending);
router.post('/purchase-order-convert', protect, purchaseController.createPurchaseFromPO);
router.post('/purchase/mail', protect, purchaseController.sendPurchaseEmailAndUpdateStatus);
router.get('/purchase-download-report', purchaseController.downloadPurchasesReport);

// GRN
router.put('/grn/:id', protect, upload.single('signatureImage'), grnController.updateGrn);
router.post('/create-grn', protect, upload.single('signatureImage'), grnController.createGrn);
router.delete('/delete-grn/:id', protect, grnController.deleteGrn);
router.get('/purchase-for-grn/:id', protect, grnController.getPurchaseForGrn);
router.get('/purchases-grn', protect, grnController.getAllPurchasesForGRN);
router.get('/grn-pendings', protect, grnController.getAllGRNPendings);
router.get('/grn-list', protect, grnController.getAllGrnList);
router.get('/grn-approvals', protect, grnController.getAllGrns);
router.get('/grn/:id', protect, grnController.getGrnById);
router.get('/view-grn/:id', protect, grnController.viewGrnById);
router.put('/grn-approve/:id', protect, grnController.approveGrn);
router.get('/grn-by-purchase/:purchaseId', protect, grnController.getGrnsByPurchase);
router.get('/grn-download-report', grnController.downloadGRNReport);

// IIR
router.post('/iir/:id', protect, upload.single('signatureImage'), iirController.updateIir);
router.post('/iir-approve', protect, iirController.approveIir);
router.get('/iir/:grnId', protect, iirController.getIirByGrnOrItemId);
router.get('/view-iir/:grnId', protect, iirController.viewIirByGrnAndItem);
router.get('/iir', protect, iirController.getAllIirs);
router.get('/iir-list', protect, iirController.getIirsforApproval);
router.get('/iir-download-report', iirController.downloadIirReport);
router.get('/irr-breakdown-deviation', iirController.getGrnBreakDown);

// Sample Master
router.get('/sample-master', protect, sampleMasterController.getAllSamples);
router.get('/sample-master-active', protect, sampleMasterController.getSampleByQuantity);
router.post('/sample-master', protect, sampleMasterController.createSample);
router.put('/sample-master/:id', protect, sampleMasterController.updateSample);
router.delete('/sample-master/:id', protect, sampleMasterController.deleteSample);

// Page Format
router.get('/page-formats', protect, pageFormatController.getAllPageFormats);
router.get('/format-by-module/:moduleName', protect, pageFormatController.getFormatByModule);
router.post('/page-format', protect, pageFormatController.createPageFormat);
router.put('/page-format/:id', protect, pageFormatController.updatePageFormat);
router.delete('/page-format/:id', protect, pageFormatController.deletePageFormat);

// Quality Testing
router.get('/quality-testing', protect, qualityTestingController.getAllPurchases);
router.get('/quality-testing/:id', protect, qualityTestingController.getPurchaseById);
router.post('/quality-testing', protect, qualityTestingController.saveQualityTest);
router.get('/quality-testing/history/:purchaseId', protect, qualityTestingController.getQualityTestHistory);
router.delete('/quality-testing/:id', protect, purchaseController.deletePurchase);

//purchase Order
router.post('/purchase-order', protect, upload.single('signatureImage'), purchaseOrderValidator, purchaseOrderController.createPurchaseOrder);
router.get('/purchase-orders', protect, purchaseOrderController.listPurchaseOrders);
router.get('/purchase-pendings', protect, purchaseOrderController.listPurchasePendings);
router.get('/purchase-orders/:id', protect, purchaseOrderController.getPurchaseOrderById);
router.put('/purchase-orders/:id', protect, upload.single('signatureImage'), updatePurchaseOrderValidator, purchaseOrderController.updatePurchaseOrder);
router.delete('/purchase-orders/:id', protect, purchaseOrderController.deletePurchaseOrder);
router.get('/purchase-minimal', protect, purchaseOrderController.listPurchaseOrdersMinimal);

// Helper routes for purchase order creation
router.get('/user/type/:type', protect, purchaseOrderController.listUsersByType);
router.get('/supplier-for-bill', protect, purchaseOrderController.listSuppliersForBill);
router.get('/user/:id', protect, purchaseOrderController.getUserById);
router.get('/supplier/:id', protect, purchaseOrderController.getSupplierById);
router.get('/productsrecent', protect, purchaseOrderController.getRecentProductsWithSearch);
router.get('/bankdetailsrecent', protect, purchaseOrderController.listBankDetails);
router.get('/signaturesrecent', protect, purchaseOrderController.getUserSignatures);
router.get('/tax-group-details', protect, purchaseOrderController.getAllTaxGroupsDetails);

//signature
router.post('/signatures', protect, upload.single('signatureImage'), createSignatureValidator, SignatureController.createSignature);
router.get('/signatures', protect, SignatureController.getUserSignatures);
router.put('/signatures/:signatureId', protect, upload.single('signatureImage'), updateSignatureValidator, SignatureController.updateSignature);
router.delete('/signatures/:signatureId', protect, SignatureController.deleteSignature);
router.patch('/signatures/set-default/:signatureId', protect, SignatureController.setAsDefaultSignature);
router.patch('/signatures/status/:signatureId', protect, SignatureController.updateSignatureStatus);
router.post('/paymentmode', protect, SignatureController.createPaymentMode);
router.get('/paymentmode', protect, SignatureController.listPaymentModes);

//currency
router.post('/currency', protect, createCurrencyValidator, currencyController.createCurrency);
router.get('/currency', protect, currencyController.getAllCurrencies);
router.put('/currency/:id', protect, currencyController.updateCurrency);
router.delete('/currency/:id', protect, currencyController.deleteCurrency);
router.patch('/currency/:id', protect, currencyController.updateCurrencyStatus);

//bankDetails
router.post('/bank-accounts', protect, createBankDetailValidator, BankDetailController.createBankDetail);
router.get('/bank-accounts', protect, BankDetailController.listBankDetails);
router.put('/bank-accounts/:id', protect, updateBankDetailValidator, BankDetailController.updateBankDetail);
router.delete('/bank-accounts/:id', protect, BankDetailController.deleteBankDetail);
router.patch('/bank-accounts/status/:id', updateBankDetailStatusValidator, BankDetailController.updateBankDetailStatus);
// Amounts added to a bank account (loans, borrowings, ...)
router.get('/bank-deposits', protect, BankDepositController.listBankDeposits);
router.post('/bank-deposits', protect, BankDepositController.createBankDeposit);
router.put('/bank-deposits/:id', protect, BankDepositController.updateBankDeposit);
router.delete('/bank-deposits/:id', protect, BankDepositController.deleteBankDeposit);
router.get('/bank-transactions', protect, BankDetailController.listBankTransactions);
router.post('/bank-reconcile/:id', protect, BankDetailController.reconcileTransaction);
router.get('/bank-petty', protect, BankDetailController.listFinancialDetails);
router.get('/bank-transactions-reconcile', protect, BankDetailController.listBankTransactionsReconciled);
router.get('/bank-transactions-details/:id', protect, BankDetailController.getBankTransactionDetails);
router.get('/reconciliation-download-report', protect, BankDetailController.downloadReconciliationReport);
router.get('/transactions-download-report', BankDetailController.downloadTransactionsReport);

//company
router.put('/company-details/:userId', protect, uploadCompanyFields, handleUploadError, updateCompanySettingsValidator, CompanySettings.updateCompanySettings);
router.get('/company-details/:userId', protect, CompanySettings.getCompanySettings);
router.get('/system-settings', protect, CompanySettings.getBasicDetails);
router.patch('/company/setup', protect, setup.single('siteLogo'), CompanySettings.updateCompanySetup);
router.post('/create-general-settings', protect, CompanySettings.createOrUpdateGeneralSetting);
router.get('/general-settings-list', protect, CompanySettings.listGeneralSettings);

//customer
router.post('/customers', protect, upload.single('image'), createCustomerValidator, customerController.createCustomer);
router.put('/customers/:id', protect, upload.single('image'), customerController.updateCustomer);
router.get('/customers', protect, customerController.getCustomers);
router.get('/customers/:id', protect, customerController.getCustomerById);
router.delete('/customers/:id', protect, customerController.deleteCustomer);
router.post('/customers/minimal', protect, customerController.createMinimalCustomer);
router.get('/download-customer-report', protect, customerController.downloadCustomerSaleOrdersReport);

//localization
router.get('/localization', protect, localizationController.getDropdownOptions);
router.post('/localizations', protect, localizationController.saveLocalization);
router.get('/localizations', protect, localizationController.getLocalization);
router.get('/settings-dropdown', localizationController.getSettingsDropdownList);

//Quotation
router.post('/quotations', protect, upload.single('signatureImage'), quotationValidator, quotationController.createQuotation);
router.get('/quotations', protect, quotationController.listQuotations);
router.get('/quotations/:id', quotationController.getQuotationById);
router.put('/quotations/:id', protect, upload.single('signatureImage'), updateQuotationValidator, quotationController.updateQuotation);
router.delete('/quotations/:id', protect, quotationController.deleteQuotation);
router.get('/quotations', protect, quotationController.listQuotations);
router.get('/customers-all', protect, quotationController.getAllCustomers);
router.get('/quotations-minimal', protect, quotationController.getAllCustomers);
router.patch('/quotations-status/:id', protect, quotationController.updateQuotationStatus);
router.post('/quotations/mail', protect, quotationController.sendQuotationEmailAndUpdateStatus);

// Sale Order
router.post('/sale-order', protect, upload.single('signatureImage'), createSaleOrder);
router.get('/sale-orders', protect, getAllSaleOrders);
router.get('/sale-order/:id', protect, getSaleOrderById);
router.put('/sale-order/:id', protect, upload.single('signatureImage'), updateSaleOrder);
router.get('/view-sale-order/:id', protect, viewSaleOrderById);
router.delete('/sale-order/:id', protect, deleteSaleOrder);
router.post('/sale-order/mail', protect, sendSaleOrderEmailAndUpdateStatus);
router.get('/saleOrder-download-report', downloadSaleOrderReport);
router.get('/get-saleOrder-status/:id', protect, getSaleOrderStatus)

//invoicetemplate
router.post('/invoice-template', protect, invoiceTemplateController.createOrUpdateTemplate);
router.get('/invoice-templates', protect, invoiceTemplateController.getAllTemplates);

//Invoice
router.post('/invoices', protect, upload.single('signatureImage'), createInvoiceValidator, invoiceController.createInvoice);
router.post('/invoices/mail', protect, invoiceController.sendInvoiceEmail);
router.post('/invoices/update-status', protect, invoiceController.updateInvoiceStatus);
router.get('/invoices/next-number', protect, invoiceController.getNextInvoiceNumber);
router.get('/invoices', protect, invoiceController.getAllInvoices);
router.get('/invoices/:id', protect, invoiceController.getInvoice);
router.get('/invoices/details/:id', invoiceController.getInvoice);
router.put('/invoices/:id', protect, upload.single('signatureImage'), invoiceController.updateInvoice);
router.delete('/invoices/:id', protect, invoiceController.deleteInvoice);
router.post('/quotation-convert-to-invoice/:quotationId', protect, upload.single('signatureImage'), invoiceController.convertQuotationToInvoice);
router.post('/invoice/payment', protect, invoiceController.recordInvoicePayment);
router.post('/invoices-minimal', protect, invoiceController.listInvoicesMinimal);
// router.get('/invoice-payment-details/:id', protect, invoiceController.getInvoicePaymentDetails);
router.get('/details-with-voucher/:id', protect, invoiceController.getInvoicePaymentDetailsWithVoucher);
router.get('/invoices-recurring', protect, invoiceController.getChildInvoices);
router.post('/invoices-minimal-delivery', protect, invoiceController.listInvoicesMinimalWithoutChallan);
router.get('/invoice-download-report', invoiceController.downloadInvoiceReport);
router.post('/eway-bill/generate', protect, ewayBillController.generateEwayBill);
router.get('/eway-bill/invoice/:invoiceId', protect, ewayBillController.getEwayBillByInvoice);
router.get('/eway-bill/print/:id', ewayBillController.getEwayBillPrintDetails);
router.get('/eway-bill/print/invoice/:invoiceId', ewayBillController.getEwayBillPrintDetailsByInvoice);
router.get('/eway-bill/:id', protect, ewayBillController.getEwayBill);
router.put('/eway-bill/:id', protect, ewayBillController.updateEwayBill);
router.post('/eway-bill/cancel/:id', protect, ewayBillController.cancelEwayBill);
router.delete('/eway-bill/:id', protect, ewayBillController.deleteEwayBill);
router.get('/invoice-for-payment', protect, invoiceController.getAllInvoicesForPayment);
router.get("/payments-history-invoice/:invoiceId", invoiceController.getPaymentHistoryByInvoiceId);

//Email Settings
router.post("/email-settings", protect, emailSettingsController.createOrUpdateEmailSettings);
router.get("/email-settings", protect, emailSettingsController.getEmailSettings);

//Email Template
router.post("/email-template", protect, emailTeamplateController.createEmailTemplate);
router.get("/email-template", protect, emailTeamplateController.listEmailTemplates);
router.put("/email-template/:id", protect, emailTeamplateController.updateEmailTemplate);
router.delete("/email-template/:id", protect, emailTeamplateController.deleteEmailTemplate);
router.get("/notification-types", protect, emailTeamplateController.listNotificationTypes);

//credit notes
router.post('/credit-notes', protect, upload.single('signatureImage'), createCreditNoteValidator, creditNoteController.createCreditNote);
router.get('/credit-notes', protect, creditNoteController.getAllCreditNotes);
router.get('/credit-notes/:id', protect, creditNoteController.getCreditNoteById);
router.put('/credit-notes/:id', protect, upload.single('signatureImage'), creditNoteController.updateCreditNote);
router.delete('/credit-notes/:id', protect, creditNoteController.deleteCreditNote);

//delivery challan
router.post('/delivery-challan', protect, upload.single('signatureImage'), createDeliveryChallanValidator, deliveryChallanController.createDeliveryChallan);
router.get('/delivery-challan', protect, deliveryChallanController.getDeliveryChallans);
router.get('/delivery-challan/:id', protect, deliveryChallanController.getDeliveryChallanById);
router.put('/delivery-challan/:id', protect, upload.single('signatureImage'), deliveryChallanController.updateDeliveryChallan);
router.delete('/delivery-challan/:id', protect, deliveryChallanController.deleteDeliveryChallan);

//inventory
router.get('/inventory', protect, inventoryController.listInventory);
router.get('/inventory/history/:id', protect, inventoryController.getInventoryHistory);
router.post('/inventory', protect, inventoryController.updateStock);
router.get('/get-inventory-log/:id', protect, inventoryController.getInventoryLog);
router.get('/moving-products', protect, inventoryController.getMovingProducts);

//Bom Routes
router.post('/bom', protect, createBOM);

// CORRECT - matches `/bom/check/:id`
router.get('/bom/check/:final_good', protect, getBOM)
router.post('/approve_bom', protect, approveBOM)
router.post('/review_bom', protect, reviewBOM)
router.put('/re_revison_bom', protect, reReviewBom)

// Work Flow Chart
router.post('/work-flow-chart', protect, upload.any(), createWorkflow);
router.get('/get_work-flow-chart/:id', protect, getWorkflow)

// Bom and Workflow Data 
router.get('/get-bom-workflow/:id', protect, quotationController.getBOMandWorkFlow)

//Check Raw Material Availability 
router.post('/check-product-availability', protect, getRawMaterialAvailability)

// Get insufficient Data Details
router.post('/get-insufficient-data', protect, purchaseController.getInsufficientData)

// MRIN data details
router.get('/get-saleorder-mrin', protect, mrinController.getAllSaleOrdersForMrin)
router.get('/get-saleorderitem-mrin/:id', protect, mrinController.getSaleOrderByIdMrin)
router.post('/get-data-create-mrin/:id', protect, mrinController.getMrinData)
router.get('/get-inventorylog-grn/:id', protect, mrinController.getInventoryLogGrn)
router.get('/decreased-grn-history/:grnId', mrinController.getGrnDecreaseHistory);
router.post('/create-mrin', protect, mrinController.generateMRIN)
router.post('/update-mrin/:id', protect, mrinController.updateMrin)
router.get('/get-production-mrin', protect, mrinController.getAllProductionMRIN);
router.get('/get-received-mrin', protect, mrinController.getAllReceivedApprove);
router.get('/get-approval-mrin', protect, mrinController.getAllApprovalMRIN);
router.get('/get-issue-mrin', protect, mrinController.getAllIssueMRIN);
router.get('/get-mrin/:id', protect, mrinController.getMrinDataById)
router.put('/approve-mrin/:id', protect, mrinController.approveMRIN);
router.put('/received-mrin/:id', protect, mrinController.receivedMRIN);
router.put('/received-approved-mrin/:id', protect, mrinController.receivedApproveMRIN);
router.get('/mrinsrecent', protect, mrinController.getRecentMRINsWithSearch);
router.delete('/mrin/:id', protect, mrinController.deleteMRIN);

// Excess Issue Note
router.post('/excess-issue-note', protect, einController.createEIN);
router.get('/excess-issue-notes', protect, einController.getAllEINs);
router.get('/excess-issue-pendings', protect, einController.getEinPendings);
router.get('/excess-issue-note/:id', protect, einController.getEINById);
router.put('/excess-issue-note/:id', protect, einController.updateEIN);
// router.put('/store/:id', protect, einController.updateStoreEIN);
router.post("/ein-accept-item", protect, einController.acceptEINItem);
router.post("/ein-scrap-item", protect, einController.scrapEINItem);
router.get('/get-inventorylog-grn-excess/:id', protect, einController.getInventoryLogEin);
router.get('/view-ein/:id', protect, einController.viewEinById);
// router.delete('/excess-issue-note/:id', protect, einController.deleteEIN);
router.get('/ein-download-report', einController.downloadEinReport);
router.get('/scrap-logs', einController.getScrapLogs);
router.get('/mrins-ein', einController.getAllMRINsWithSearch);

// Instrument
router.post('/createInstrument', protect, upload.single("instrument_image"), createInstrument)
router.get('/getinstrumentData', protect, getInstruments)
router.post("/updateInstrument/:id", upload.single("instrument_image"), protect, updateInstrument);
router.delete("/deleteInstrument/:id", protect, deleteInstrument);
router.get("/get-recent-instruments", protect, getRecentInstrumentsWithSearch);

//staff
router.post('/staff', protect, upload.single('profileImage'), createStaffValidator, userController.createStaffUser);
router.put('/staff/:id', protect, upload.single('profileImage'), userController.updateStaffUser);
router.get('/staff', protect, userController.listStaffUsers);
router.delete('/staff/:id', protect, userController.deleteStaffUser);
router.get("/get-recent-users", protect, userController.getRecentUserWithSearch);

//roles
router.get('/roles', protect, roleController.getRoles);
router.get('/roles-minimal', protect, roleController.getAllRoles);
router.post('/roles', protect, createRoleValidator, roleController.createRole);
router.put('/roles/:id', protect, roleController.updateRole);
router.delete('/roles/:id', protect, roleController.deleteRole);
router.get('/user-by-role/:roleId', protect, roleController.listUsersByRole);

//permission
router.get('/permissions/:roleId', protect, permissionController.getPermissionsByRole);
router.get('/module-hierarchy', protect, permissionController.getModuleHierarchy);
router.post('/permissions', protect, permissionController.createOrUpdatePermissions);

//report
router.get('/inventory/stock-summary', protect, reportController.getInventoryStockSummary);
router.get('/report/inventory', protect, reportController.getInventoryReport);
router.get('/report/best-seller', protect, reportController.getBestSellerReport);
router.get('/report/low-stock', protect, reportController.getLowStockReport);
router.get('/report/stock-history', protect, reportController.getStockHistoryReport);
router.get('/report/out-of-stock', protect, reportController.getOutStockReport);

//accounting report
router.get('/report/income', protect, accountingReportController.getIncomeStats);
router.get('/report/expense', protect, accountingReportController.getPurchaseReport);
router.get('/report/payment-summary', protect, accountingReportController.getPaymentSummaryReport);

//transaction report 
router.get('/report/sales', protect, transactionReportController.getInvoiceSalesReport);
router.get('/report/sales-return', protect, transactionReportController.getCreditNoteSalesReport);
router.get('/report/purchase', protect, transactionReportController.getPurchaseReport);
router.get('/report/purchase-order', protect, transactionReportController.getPurchaseOrderReport);
router.get('/report/debit-note', protect, transactionReportController.getDebitNoteReport);
router.get('/report/quotation', protect, transactionReportController.getQuotationSalesReport);

//security Settings
router.put('/security/reset-password/:userId', protect, securityController.resetPassword);
router.delete('/security/delete-account/:userId', protect, securityController.deleteAccount);
router.get('/security/login-activities/:userId', protect, securityController.getLoginActivitiesByUser);

//dashboard 
router.get('/dashboard', protect, dashboardController.getDashboard);

//expense
router.post("/expenses", protect, upload.single("attachment"), createExpenseValidator, expenseController.createExpense);
router.get("/expenses", protect, expenseController.getAllExpenses);
router.get("/expenses/:id", protect, expenseController.getExpenseById);
router.put("/expenses/:id", protect, upload.single("attachment"), expenseController.updateExpense);
router.delete("/expenses/:id", protect, expenseController.deleteExpense);
router.get('/expenses-download-report', expenseController.downloadExpensesReport);

//expenseCategory
router.post("/expense-category", protect, expenseCategoryController.createExpenseCategory);
router.get("/expense-category", protect, expenseCategoryController.getAllExpenseCategories);
router.get("/expense-category/:id", protect, expenseCategoryController.getExpenseCategoryById);
router.put('/expense-category/:id', protect, expenseCategoryController.updateExpenseCategory);
router.delete('/expense-category/:id', protect, expenseCategoryController.deleteExpenseCategory);
router.get("/expense-category-minimal", protect, expenseCategoryController.listExpenseCategories);

// Assets
router.get('/assets', assetController.getAllAssets);
router.get('/assets/:id', assetController.getAssetById);
router.post('/assets', protect, assetController.createAsset);
router.put('/assets/:id', protect, assetController.updateAsset);
router.delete('/assets/:id', protect, assetController.deleteAsset);
router.get('/download-assets', assetController.downloadAssetsReport);

//pettyCash
router.post("/petty-cash", protect, pettyCashController.createPettyCash);
router.get("/petty-cash", protect, pettyCashController.listPettyCash);
router.get("/bank-petty-chart", protect, pettyCashController.getFinancialSummary);
router.put("/petty-cash", protect, pettyCashController.returnPettyCash);
router.get("/petty-cash-transaction", protect, pettyCashController.listPettyCashTransactions);
router.get('/pettycash-download-report', pettyCashController.downloadPettyCashReport);

//app-version
router.get("/app-version", appVersionController.getAppVersionStatus);

//custom-fields
router.post('/custom-fields', protect, createCustomFieldValidator, customFieldController.createCustomField);
router.get('/custom-fields', protect, customFieldController.getAllCustomFields);
router.get('/custom-fields/:id', protect, customFieldController.getCustomFieldById);
router.put('/custom-fields/:id', protect, updateCustomFieldValidator, customFieldController.updateCustomField);
router.delete('/custom-fields/:id', protect, customFieldController.deleteCustomField);
router.get('/custom-fields-minimal', protect, customFieldController.getCustomFieldsMinimal);

//custom-field-data-types
router.post('/custom-field-data-types', protect, createCustomFieldDataTypeValidator, customFieldDataTypeController.createCustomFieldDataType);
router.get('/custom-field-data-types', protect, customFieldDataTypeController.getAllCustomFieldDataTypes);


// Route card Apis
router.get('/get-mrin-route-card', protect, routeCardController.getAllProductionMRIN)
router.get('/get-mrin-route-card/:id', protect, routeCardController.getMRINforRouteCreate)
router.get('/get-staff-route-card', protect, routeCardController.getCustomersForRouteCard)
router.post('/save-route-card', protect, routeCardController.createRouteCard)
router.get('/get-user-role', protect, routeCardController.getUserRole)


// Final Goods API
router.get('/final-goods-list', protect, finalGoodsController.listFinalGoods);
router.get('/final-goods-log/:id', protect, finalGoodsController.getFinalGoodLog);

// Invoice Api
router.get('/sale-orders-invoice', protect, invoiceController.getSaleOrders);
router.get('/mrin-details-invoice/:id', protect, invoiceController.getMrinDetailsForInvoice);
// route
router.get('/available-qty-invoice', protect, invoiceController.getAvailableQtyForInvoice);

// PGRN
router.get('/get-product-pgrn', protect, PgrnController.getProductForPGRN);
router.post('/create-pgrn', protect, PgrnController.createPGRN);
router.get('/get-all-pgrn', protect, PgrnController.getAllPGRN);
router.get('/get-all-pgrn-review', protect, PgrnController.getAllPGRNReview);
router.get('/get-pgrn-data/:id', protect, PgrnController.getSinglePGRN);
router.put('/update-pgrn-data/:id', protect, PgrnController.updatePGRN);
router.get('/get-pending-pgrn', protect, PgrnController.getAllPendingPGRN);
router.get('/get-pgrn-accept/:id', protect, PgrnController.getPGRNAccept);
router.put('/accept-pgrn/:id', protect, PgrnController.acceptPGRN);
router.put('/review-pgrn/:id', protect, PgrnController.reviewPgrn);
router.get('/pgrn-download-report', PgrnController.downloadPgrnReport);

// Trash Api
router.get('/get-all-tash', protect, trashController.getAllTrash);
router.delete('/delete-trash/:id', protect, trashController.deleteTrash);

// Tools 
router.post('/tool-request', protect, toolsAndMachinesController.requestTool)
router.put('/update-tool-request/:id', protect, toolsAndMachinesController.updateTool)
router.get('/get-all-tools', protect, toolsAndMachinesController.getAllTools)
router.delete('/delete-tools/:id', protect, toolsAndMachinesController.deleteTools)

// Assets
router.post('/assets-request', protect, toolsAndMachinesController.requestAsset)
router.put('/update-assets-request/:id', protect, toolsAndMachinesController.updateAsset)
router.get('/get-all-assets', protect, toolsAndMachinesController.getAllAssets)
router.delete('/delete-assets/:id', protect, toolsAndMachinesController.deleteAsset)

// Machine
router.post('/machines-request', protect, toolsAndMachinesController.requestMachine)
router.get('/get-all-machines', protect, toolsAndMachinesController.getAllMachines)
router.put('/update-machines-request/:id', protect, toolsAndMachinesController.updateMachine)
router.delete('/delete-machines/:id', protect, toolsAndMachinesController.deleteMachine)

// Pending Request
router.get('/pending-requests', protect, toolsAndMachinesController.getAllPendingRequests)
router.put('/accept-request/:id', protect, uploadToolFields, toolsAndMachinesController.acceptPendingRequest)
router.delete('/delete-request/:id', protect, toolsAndMachinesController.deletePendingRequest)

// Instrument
router.post('/instrument-request', protect, uploadToolSingle, toolsAndMachinesController.requestInstrument)
router.get('/get-all-instruments', protect, toolsAndMachinesController.getAllInstruments)
router.put('/update-instrument/:id', protect, uploadToolSingle, toolsAndMachinesController.updateInstrument)
router.delete('/delete-instrument/:id', protect, toolsAndMachinesController.deleteInstrument)

// Accept Request
router.get('/completed-requests', protect, toolsAndMachinesController.getAllCompletedRequests)
router.post('/issue-tool-machines', protect, toolsAndMachinesController.issueToolMachine)
router.post('/restock-tool-machines', protect, toolsAndMachinesController.reStcokToolMachine)

// Helper 
router.get("/pending-counts", protect, helperController.getPendingCounts);
router.get("/next-id/:module", helperController.getNextDocumentId);
router.get("/outdatedCurrency", helperController.getCurrencyUpdateStatus);

// Voucher
router.post('/add', protect, voucherController.addVoucher);
router.get('/voucher/:customerId', protect, voucherController.getCustomerVoucher);
router.get('/vouchers', protect, voucherController.getAllCustomersWithVoucher);
router.post('/use-payment', protect, voucherController.useVoucherForPayment);

// Supplier Voucher
router.post('/supplier-voucher/add', protect, supplierVoucherController.addVoucher);
router.get('/supplier-voucher/:supplierId', protect, supplierVoucherController.getSupplierVoucher);
router.get('/supplier-vouchers', protect, supplierVoucherController.getAllSuppliersWithVoucher);
router.post('/supplier-voucher/use-payment', protect, supplierVoucherController.useVoucherForPayment);

// SPARE Module 
router.get('/spare', protect, spareController.getAllSpares);
router.get('/spare/download', protect, spareController.downloadSpares); // must stay above /spare/:id
router.get('/spare/:id', protect, spareController.getSpareById);
router.post('/spare', protect, upload.single('spareImage'), spareController.createSpare);
router.put('/spare/:id', protect, upload.single('spareImage'), spareController.updateSpare);
router.delete('/spare/:id', protect, spareController.deleteSpare);


// Spare Request 
router.get('/spare-request', protect, spareController.getAllSpareRequest)
router.get('/spare-request/:id/issue-logs', protect, spareGrnController.getIssueLogs)
router.get('/spare-request/:id', protect, spareController.getRequestById)
router.post('/spare-request', protect, spareController.createSpareRequest)
router.put('/spare-request/:id', protect, spareController.updateSpareRequest)
router.delete('/spare-request/:id', protect, spareController.deleteSpareRequest)

//Spare Request accept
router.get('/spare-request-accept', protect, spareController.getPendingRequest)
router.put('/spare-request-accept/:id', protect, spareController.acceptSpareRequest)

// Spare Purchase routes 
router.post('/spare-purchase', protect, sparePurchaseController.createSparePurchase)
router.get('/spare-purchase', protect, sparePurchaseController.getAllSparePurchases)
router.get('/spare-purchase/:id', protect, sparePurchaseController.getSparePurchaseById)
router.put('/spare-purchase/:id', protect, sparePurchaseController.updateSparePurchase)
router.delete('/spare-purchase/:id', protect, sparePurchaseController.deleteSparePurchase)


// Grn
// routes/spareGrn.routes.js
router.get('/spare-purchase-for-grn', protect, spareGrnController.getSparePurchaseForGrn);
router.get('/spare-purchase-for-grn/:id', protect, spareGrnController.getSparePurchaseDetails);
router.get('/spare-grn/by-purchase/:purchaseId', protect, spareGrnController.fetchSpareGrnsByPurchase);
router.get('/spare-grn/:id', protect, spareGrnController.getSpareGrnById);
router.post('/spare-grn', protect, upload.none(), spareGrnController.generateSpareGrn);
router.put('/spare-grn/:id', protect, upload.none(), spareGrnController.updateSpareGrn);
router.delete('/spare-grn/:id', protect, spareGrnController.deleteSpareGrn);
router.put('/move-spare-to-stock/:grnId', protect, spareGrnController.moveGrnToSpareStock)

// get Spare Inventory Routes
router.get('/get-all-spare-inventory',protect, spareGrnController.getAllSparesInventory),
router.get('/download-spare-inventory',protect, spareGrnController.downloadSparesInventory),
router.get('/get-inventory-transaction/:spareId',protect, spareGrnController.getSpareInventoryLogs),
router.post('/issue-spare-for-request/:id',protect,spareGrnController.issueSpares),

//Post a mail for notification
router.post('/post-mail',protect, mailController.sendNotificationMail)

module.exports = router;
