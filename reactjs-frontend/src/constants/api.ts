const BASE_URL = import.meta.env.VITE_API_BASE_URL;
const API_BASE_URL = BASE_URL + "/api";
const Constants = {
  API_BASE_URL,
  BASE_URL,
  LOGIN_URL: `${API_BASE_URL}/auth/login`,
  REGISTER_URL: `${API_BASE_URL}/auth/register`,
  APP_VERSION_URL: `${API_BASE_URL}/admin/app-version`,
  FETCH_SETUP_DROPDOWNS_URL: `${API_BASE_URL}/admin/settings-dropdown`,
  UPDATE_COMPANY_SETUP_URL: `${API_BASE_URL}/admin/company/setup`,
  FETCH_USER_PROFILE_URL: `${API_BASE_URL}/admin/profile`,
  FETCH_COUNTRIES_URL: `${API_BASE_URL}/admin/countries`,
  FETCH_STATES_URL: `${API_BASE_URL}/admin/states`,
  FETCH_CITIES_URL: `${API_BASE_URL}/admin/cities`,
  UPDATE_PROFILE_URL: `${API_BASE_URL}/admin/profile`,

  FETCH_UNITS_URL: `${API_BASE_URL}/admin/units`,
  CREATE_UNIT_URL: `${API_BASE_URL}/admin/units`,
  GET_UNIT_URL: `${API_BASE_URL}/admin/units`,
  UPDATE_UNIT_URL: `${API_BASE_URL}/admin/units`,
  DELETE_UNIT_URL: `${API_BASE_URL}/admin/units`,

  CREATE_BRAND_URL: `${API_BASE_URL}/admin/brands`,
  FETCH_BRAND_LIST_URL: `${API_BASE_URL}/admin/brands`,
  GET_BRAND_URL: `${API_BASE_URL}/admin/brands`,
  UPDATE_BRAND_URL: `${API_BASE_URL}/admin/brands`,
  DELETE_BRAND_URL: `${API_BASE_URL}/admin/brands`,

  FETCH_CATEGORY_LIST_URL: `${API_BASE_URL}/admin/categories`,
  CREATE_CATEGORY_URL: `${API_BASE_URL}/admin/categories`,
  UPDATE_CATEGORY_URL: `${API_BASE_URL}/admin/categories`,
  GET_CATEGORY_URL: `${API_BASE_URL}/admin/categories`,
  DELETE_CATEGORY_URL: `${API_BASE_URL}/admin/categories`,

  CREATE_TAX_RATE_URL: `${API_BASE_URL}/admin/tax-rates`,
  FETCH_TAX_RATE_LIST_URL: `${API_BASE_URL}/admin/tax-rates`,
  GET_TAX_RATE_URL: `${API_BASE_URL}/admin/tax-rates`,
  UPDATE_TAX_RATE_URL: `${API_BASE_URL}/admin/tax-rates`,
  DELETE_TAX_RATE_URL: `${API_BASE_URL}/admin/tax-rates`,

  FETCH_TAX_GROUP_LIST_URL: `${API_BASE_URL}/admin/tax-groups`,
  CREATE_TAX_GROUP_URL: `${API_BASE_URL}/admin/tax-groups`,
  GET_TAX_GROUP_URL: `${API_BASE_URL}/admin/tax-groups`,
  UPDATE_TAX_GROUP_URL: `${API_BASE_URL}/admin/tax-groups`,
  DELETE_TAX_GROUP_URL: `${API_BASE_URL}/admin/tax-groups`,

  // Products
  FETCH_PRODUCTS_URL: `${API_BASE_URL}/admin/products`,
  GET_PRODUCT_URL: `${API_BASE_URL}/admin/products`,
  FETCH_PRODUCT_CATEGORIES_URL: `${API_BASE_URL}/admin/product-categories`,
  FETCH_PRODUCT_BRANDS_URL: `${API_BASE_URL}/admin/product-brands`,
  FETCH_PRODUCT_UNITS_URL: `${API_BASE_URL}/admin/product-units`,
  FETCH_PRODUCT_TAXES_URL: `${API_BASE_URL}/admin/product-taxes`,
  CREATE_PRODUCT_URL: `${API_BASE_URL}/admin/products`,
  UPDATE_PRODUCT_URL: `${API_BASE_URL}/admin/products`,
  DELETE_PRODUCT_URL: `${API_BASE_URL}/admin/products`,
  DISPLAY_ALL_PRODUCTS_URL: `${API_BASE_URL}/admin/display-all-products`,

  // Suppliers
  CREATE_SUPPLIER_URL: `${API_BASE_URL}/admin/suppliers`,
  GET_SUPPLIERS_URL: `${API_BASE_URL}/admin/suppliers`,
  UPDATE_SUPPLIER_URL: `${API_BASE_URL}/admin/suppliers`,
  DELETE_SUPPLIER_URL: `${API_BASE_URL}/admin/suppliers`,
  GET_SUPPLIER_DOWNLOAD_REPORT_URL: `${API_BASE_URL}/admin/download-supplier-report`,

  // Signatures
  GET_SIGNATURES_URL: `${API_BASE_URL}/admin/signatures`,
  CREATE_SIGNATURE_URL: `${API_BASE_URL}/admin/signatures`,
  UPDATE_SIGNATURE_URL: `${API_BASE_URL}/admin/signatures`,
  DELETE_SIGNATURE_URL: `${API_BASE_URL}/admin/signatures`,
  UPDATE_SIGNATURE_STATUS_URL: `${API_BASE_URL}/admin/signatures/status`,
  UPDATE_SIGNATURE_DEFAULT_URL: `${API_BASE_URL}/admin/signatures/set-default`,
  // Bank Account
  GET_BANK_ACCOUNTS_URL: `${API_BASE_URL}/admin/bank-accounts`,
  CREATE_BANK_ACCOUNT_URL: `${API_BASE_URL}/admin/bank-accounts`,
  UPDATE_BANK_ACCOUNT_URL: `${API_BASE_URL}/admin/bank-accounts`,
  DELETE_BANK_ACCOUNT_URL: `${API_BASE_URL}/admin/bank-accounts`,
  UPDATE_BANK_ACCOUNT_STATUS_URL: `${API_BASE_URL}/admin/bank-accounts/status`,
  // Amounts added to a bank account (loans, borrowings, ...)
  GET_BANK_DEPOSITS_URL: `${API_BASE_URL}/admin/bank-deposits`,
  CREATE_BANK_DEPOSIT_URL: `${API_BASE_URL}/admin/bank-deposits`,
  UPDATE_BANK_DEPOSIT_URL: `${API_BASE_URL}/admin/bank-deposits`,
  DELETE_BANK_DEPOSIT_URL: `${API_BASE_URL}/admin/bank-deposits`,

  UPDATE_COMPANY_SETTINGS_URL: `${API_BASE_URL}/admin/company-details`,
  FETCH_COMPANY_SETTINGS_URL: `${API_BASE_URL}/admin/company-details`,
  FETCH_COUNTRY_URL: `${API_BASE_URL}/admin/country`,
  FETCH_STATE_URL: `${API_BASE_URL}/admin/state`,
  FETCH_CITY_URL: `${API_BASE_URL}/admin/city`,
  FETCH_USERS_URL: `${API_BASE_URL}/admin/user/type`,
  FETCH_SUPPLIER_FOR_BILL_URL: `${API_BASE_URL}/admin/supplier-for-bill`,
  FETCH_USER_BY_ID_URL: `${API_BASE_URL}/admin/user`,
  FETCH_SUPPLIER_BY_ID_URL: `${API_BASE_URL}/admin/supplier`,
  FETCH_PRODUCTS_WITH_SEARCH_URL: `${API_BASE_URL}/admin/productsrecent`,
  FETCH_TAX_GROUPS_URL: `${API_BASE_URL}/admin/tax-group-details`,
  FETCH_BANK_ACCOUNTS_WITH_SEARCH_URL: `${API_BASE_URL}/admin/bankdetailsrecent`,
  FETCH_SIGNATURES_WITH_SEARCH_URL: `${API_BASE_URL}/admin/signaturesrecent`,

  // Purchase Orders
  CREATE_PURCHASE_ORDER_URL: `${API_BASE_URL}/admin/purchase-order`,
  FETCH_PURCHASE_ORDERS_URL: `${API_BASE_URL}/admin/purchase-orders`,
  FETCH_PURCHASE_PENDINGS_URL: `${API_BASE_URL}/admin/purchase-pendings`,
  DELETE_PURCHASE_ORDER_URL: `${API_BASE_URL}/admin/purchase-orders`,
  FETCH_PURCHASE_ORDER_URL: `${API_BASE_URL}/admin/purchase-orders`,
  UPDATE_PURCHASE_ORDER_URL: `${API_BASE_URL}/admin/purchase-orders`,
  GET_ALL_PAYMENT_MODES_URL: `${API_BASE_URL}/admin/paymentmode`,

  // Purchases
  GET_PURCHASE_ORDERS_MINIMAL_URL: `${API_BASE_URL}/admin/purchase-minimal`,
  CREATE_NEW_PURCHASE_URL: `${API_BASE_URL}/admin/purchases`,
  CONVERT_PO_TO_PURCHASE_URL: `${API_BASE_URL}/admin/purchase-order-convert`,
  GET_PURCHASE_URL: `${API_BASE_URL}/admin/purchases`,
  FETCH_PURCHASE_DETAILS_URL: `${API_BASE_URL}/admin/purchases`,
  UPDATE_PURCHASE_URL: `${API_BASE_URL}/admin/purchases`,
  DELETE_PURCHASE_URL: `${API_BASE_URL}/admin/purchases`,
  SEND_PURCHASE_MAIL_URL: `${API_BASE_URL}/admin/purchase/mail`,
  GET_PURCHASE_DOWNLOAD_REPORT_URL: `${API_BASE_URL}/admin/purchase-download-report`,

  // GRN
  UPDATE_GRN_URL: `${API_BASE_URL}/admin/grn`,
  CREATE_GRN_URL: `${API_BASE_URL}/admin/create-grn`,
  GET_GRN_BY_ID_URL: `${API_BASE_URL}/admin/grn`,
  DELETE_GRN_URL: `${API_BASE_URL}/admin/delete-grn`,
  FETCH_PURCHASE_FOR_GRN_URL: `${API_BASE_URL}/admin/purchase-for-grn`,
  GET_PURCHASE_FOR_GRN: `${API_BASE_URL}/admin/purchases-grn`,
  GET_PENDING_PURCHASE_FOR_GRN: `${API_BASE_URL}/admin/grn-pendings`,
  GET_ALL_GRN_LIST: `${API_BASE_URL}/admin/grn-list`,
  GET_GRN_PENDINGS: `${API_BASE_URL}/admin/grn-pendings`,
  GET_GRN_APPROVALS_URL: `${API_BASE_URL}/admin/grn-approvals`,
  APPROVE_GRN_URL: `${API_BASE_URL}/admin/grn-approve`,
  GET_GRN_URL: `${API_BASE_URL}/admin/grn`,
  FETCH_GRN_DETAILS_URL: `${API_BASE_URL}/admin/grn`,
  FETCH_VIEW_GRN_DETAILS_URL: `${API_BASE_URL}/admin/view-grn`,
  FETCH_GRNS_BY_PURCHASE_URL: `${API_BASE_URL}/admin/grn-by-purchase`,
  GET_GRN_DOWNLOAD_REPORT_URL: `${API_BASE_URL}/admin/grn-download-report`,

  // IIR
  UPDATE_IIR_URL: `${API_BASE_URL}/admin/iir`,
  APPROVE_IIR_URL: `${API_BASE_URL}/admin/iir-approve`,
  GET_IIR_URL: `${API_BASE_URL}/admin/iir`,
  GET_IIR_PENDING_URL: `${API_BASE_URL}/admin/iir-list`,
  FETCH_IIR_DETAILS_URL: `${API_BASE_URL}/admin/iir`,
  FETCH_VIEW_IIR_DETAILS_URL: `${API_BASE_URL}/admin/view-iir`,
  GET_IIR_DOWNLOAD_REPORT_URL: `${API_BASE_URL}/admin/iir-download-report`,
  GET_GRNBREAKDOWN_DEVIATION: `${API_BASE_URL}/admin/irr-breakdown-deviation`,

  // Sample Master
  FETCH_SAMPLE_MASTER_URL: `${API_BASE_URL}/admin/sample-master`,
  CREATE_SAMPLE_MASTER_URL: `${API_BASE_URL}/admin/sample-master`,
  UPDATE_SAMPLE_MASTER_URL: `${API_BASE_URL}/admin/sample-master`,
  DELETE_SAMPLE_MASTER_URL: `${API_BASE_URL}/admin/sample-master`,
  GET_ACTIVE_SAMPLE_MASTER_URL: `${API_BASE_URL}/admin/sample-master-active`,

  // Page Format
  CREATE_PAGE_FORMAT_URL: `${API_BASE_URL}/admin/page-format`,
  FETCH_PAGE_FORMATS_URL: `${API_BASE_URL}/admin/page-formats`,
  UPDATE_PAGE_FORMAT_URL: `${API_BASE_URL}/admin/page-format`,
  DELETE_PAGE_FORMAT_URL: `${API_BASE_URL}/admin/page-format`,
  GET_FORMAT_BY_MODULE_URL: `${API_BASE_URL}/admin/format-by-module`,

  // Quality Testing
  GET_QUALITY_TESTING_URL: `${API_BASE_URL}/admin/quality-testing`,
  GET_QUALITY_TESTING_HISTORY_URL: `${API_BASE_URL}/admin/quality-testing/history`,
  FETCH_QUALITY_TESTING_URL: `${API_BASE_URL}/admin/quality-testing`,
  SAVE_QUALITY_TEST_URL: `${API_BASE_URL}/admin/quality-testing`,
  DELETE_QUALITY_TESTING_URL: `${API_BASE_URL}/admin/quality-testing`,

  GET_SUPPLIER_PAYMENTS_URL: `${API_BASE_URL}/admin/supplierpayments`,
  FETCH_ALL_PURCHASE_FOR_DEBIT_NOTE_URL: `${API_BASE_URL}/admin/purchases-minimal`,
  GET_PURCHASE_DETAILS_URL: `${API_BASE_URL}/admin/purchases`,

  // Debit note
  CREATE_DEBIT_NOTE_URL: `${API_BASE_URL}/admin/debitnote`,
  FETCH_FOR_DEBIT_NOTE_LIST_URL: `${API_BASE_URL}/admin/debitnote`,
  GET_DEBIT_DETAILS_URL: `${API_BASE_URL}/admin/debitnote`,
  DELETE_DEBIT_NOTE_URL: `${API_BASE_URL}/admin/debitnote`,

  // Supplier payment
  DELETE_SUPPLIER_PAYMENT_URL: `${API_BASE_URL}/admin/supplierpayments`,
  CREATE_SUPPLIER_PAYMENT_URL: `${API_BASE_URL}/admin/supplierpayments`,
  UPDATE_SUPPLIER_PAYMENT_URL: `${API_BASE_URL}/admin/supplierpayments`,
  GET_ALL_PENDING_PURCHASES_URL: `${API_BASE_URL}/admin/purchases-pending`, ////////////////////////////////////////////////
  GET_ALL_PENDING_GRNS_URL: `${API_BASE_URL}/admin/grn-payment-pending`, ////////////////////////////////////////////////
  GET_ALL_PURCHASES_FOR_PAYMENT_URL: `${API_BASE_URL}/admin/purchase-for-payment`,
  GET_PAYMENT_HISTORY_BY_PURCHASE_URL: `${API_BASE_URL}/admin/payments-history-purchase`,

  // Currency
  CREATE_NEW_CURRENCY_URL: `${API_BASE_URL}/admin/currency`,
  GET_CURRENCIES_URL: `${API_BASE_URL}/admin/currency`,
  UPDATE_CURRENCY_STATUS_URL: `${API_BASE_URL}/admin/currency`,
  UPDATE_CURRENCY_URL: `${API_BASE_URL}/admin/currency`,
  DELETE_CURRENCY_URL: `${API_BASE_URL}/admin/currency`,

  // Customer
  CREATE_CUSTOMER_URL: `${API_BASE_URL}/admin/customers`,
  GET_CUSTOMERS_FOR_LIST_URL: `${API_BASE_URL}/admin/customers`,
  GET_CUSTOMER_FOR_EDIT_URL: `${API_BASE_URL}/admin/customers`,
  CREATE_CUSTOMER_MINIMAL_URL: `${API_BASE_URL}/admin/customers/minimal`,
  UPDATE_CUSTOMER_URL: `${API_BASE_URL}/admin/customers`,
  DELETE_CUSTOMER_URL: `${API_BASE_URL}/admin/customers`,
  GET_CUSTOMER_DOWNLOAD_REPORT_URL: `${API_BASE_URL}/admin/download-customer-report`,

  FETCH_LOCALIZATION_DROPDOWNS_URL: `${API_BASE_URL}/admin/localization`,
  UPDATE_LOCALIZATION_URL: `${API_BASE_URL}/admin/localizations`,

  // Quotations
  CREATE_QUOTATION_URL: `${API_BASE_URL}/admin/quotations`,
  GET_CUSTOMERS_WITH_SEARCH_URL: `${API_BASE_URL}/admin/customers-all`,
  GET_QUOTATIONS_FOR_LIST_URL: `${API_BASE_URL}/admin/quotations`,
  DELETE_QUOTATION_URL: `${API_BASE_URL}/admin/quotations`,
  FETCH_QUOTATION_DETAILS_URL: `${API_BASE_URL}/admin/quotations`,
  UPDATE_QUOTATION_URL: `${API_BASE_URL}/admin/quotations`,

  // Sale Orders
  CREATE_SALEORDER_URL: `${API_BASE_URL}/admin/sale-order`,
  GET_SALEORDERS_FOR_LIST_URL: `${API_BASE_URL}/admin/sale-orders`,
  GET_SALEORDER_BY_ID_URL: `${API_BASE_URL}/admin/sale-order`,
  UPDATE_SALEORDER_URL: `${API_BASE_URL}/admin/sale-order`,
  FETCH_VIEW_SALEORDER_URL: `${API_BASE_URL}/admin/view-sale-order`,
  DELETE_SALEORDER_URL: `${API_BASE_URL}/admin/sale-order`,
  SEND_SALEORDER_MAIL_URL: `${API_BASE_URL}/admin/sale-order/mail`,
  GET_SALEORDER_DOWNLOAD_REPORT_URL: `${API_BASE_URL}/admin/saleOrder-download-report`,
  GET_SALEORDER_STATUS: `${API_BASE_URL}/admin/get-saleOrder-status`,

  // Invoice
  MAKE_INVOICE_TEMPLATE_DEFAULT_URL: `${API_BASE_URL}/admin/invoice-template`,
  FETCH_DEFAULT_INVOICE_TEMPLATE_URL: `${API_BASE_URL}/admin/invoice-templates`,
  CREATE_NEW_INVOICE_URL: `${API_BASE_URL}/admin/invoices`,
  GET_INVOICES_FOR_LIST_URL: `${API_BASE_URL}/admin/invoices`,
  CONVERT_QUOTATION_TO_INVOICE_URL: `${API_BASE_URL}/admin/quotation-convert-to-invoice`,
  DELETE_INVOICE_URL: `${API_BASE_URL}/admin/invoices`,
  FETCH_INVOICE_FOR_EDIT_URL: `${API_BASE_URL}/admin/invoices`,
  FETCH_INVOICE_DETAILS_NO_AUTH_URL: `${API_BASE_URL}/admin/invoices/details`,
  UPDATE_INVOICE_URL: `${API_BASE_URL}/admin/invoices`,
  // FETCH_INVOICE_PAYMENT_DETAILS_URL: `${API_BASE_URL}/admin/invoice-payment-details`,
  GET_INVOICE_PAYMENT_DETAILS_WITH_VOUCHER_URL: `${API_BASE_URL}/admin/details-with-voucher`,
  CREATE_INVOICE_PAYMENT_URL: `${API_BASE_URL}/admin/invoice/payment`,
  SEARCH_INVOICES_FOR_CREDIT_NOTE_URL: `${API_BASE_URL}/admin/invoices-minimal`,
  SEARCH_INVOICES_FOR_DELIVERY_CHALLAN_URL: `${API_BASE_URL}/admin/invoices-minimal-delivery`,
  SEND_INVOICE_MAIL_URL: `${API_BASE_URL}/admin/invoices/mail`,
  UPDATE_INVOICE_STATUS_URL: `${API_BASE_URL}/admin/invoices/update-status`,
  GET_INVOICE_DOWNLOAD_REPORT_URL: `${API_BASE_URL}/admin/invoice-download-report`,
  GET_ALL_INVOICES_FOR_PAYMENT_URL: `${API_BASE_URL}/admin/invoice-for-payment`,
  GET_PAYMENT_HISTORY_BY_INVOICE_URL: `${API_BASE_URL}/admin/payments-history-invoice`,
  GENERATE_EWAY_BILL_URL: `${API_BASE_URL}/admin/eway-bill/generate`,
  GET_EWAY_BILL_BY_INVOICE_URL: `${API_BASE_URL}/admin/eway-bill/invoice`,
  EWAY_BILL_URL: `${API_BASE_URL}/admin/eway-bill`,
  CANCEL_EWAY_BILL_URL: `${API_BASE_URL}/admin/eway-bill/cancel`,
  FETCH_EWAY_BILL_PRINT_DETAILS_URL: `${API_BASE_URL}/admin/eway-bill/print`,
  FETCH_EWAY_BILL_PRINT_DETAILS_BY_INVOICE_URL: `${API_BASE_URL}/admin/eway-bill/print/invoice`,

  FETCH_SYSTEM_SETTINGS_URL: `${API_BASE_URL}/admin/system-settings`,
  CREATE_NEW_CREDIT_NOTE_URL: `${API_BASE_URL}/admin/credit-notes`,
  CREDIT_NOTE_LIST_URL: `${API_BASE_URL}/admin/credit-notes`,
  DELETE_CREDIT_NOTE_URL: `${API_BASE_URL}/admin/credit-notes`,
  FETCH_CREDIT_NOTE_FOR_EDIT_URL: `${API_BASE_URL}/admin/credit-notes`,
  UPDATE_CREDIT_NOTE_URL: `${API_BASE_URL}/admin/credit-notes`,
  FETCH_INVENTORY_LIST_URL: `${API_BASE_URL}/admin/inventory`,
  UPDATE_INVENTORY_URL: `${API_BASE_URL}/admin/inventory`,
  FETCH_INVENTORY_HISTORY_URL: `${API_BASE_URL}/admin/inventory/history`,
  UPDATE_EMAIL_SETTINGS_URL: `${API_BASE_URL}/admin/email-settings`,
  GET_EMAIL_SETTINGS_URL: `${API_BASE_URL}/admin/email-settings`,
  CREATE_ROLE_URL: `${API_BASE_URL}/admin/roles`,
  UPDATE_ROLE_URL: `${API_BASE_URL}/admin/roles`,
  DELETE_ROLE_URL: `${API_BASE_URL}/admin/roles`,
  FETCH_ROLES_FOR_LIST_URL: `${API_BASE_URL}/admin/roles`,
  CREATE_DELIVERY_CHALLAN_URL: `${API_BASE_URL}/admin/delivery-challan`,
  FETCH_DELIVERY_CHALLAN_FOR_LIST_URL: `${API_BASE_URL}/admin/delivery-challan`,
  DELETE_DELIVERY_CHALLAN_URL: `${API_BASE_URL}/admin/delivery-challan`,
  FETCH_DELIVERY_CHALLAN_FOR_EDIT_URL: `${API_BASE_URL}/admin/delivery-challan`,
  UPDATE_DELIVERY_CHALLAN_URL: `${API_BASE_URL}/admin/delivery-challan`,
  FETCH_ALL_ROLES_URL: `${API_BASE_URL}/admin/roles-minimal`,

  // Staff
  CREATE_STAFF_URL: `${API_BASE_URL}/admin/staff`,
  FETCH_STAFF_FOR_LIST_URL: `${API_BASE_URL}/admin/staff`,
  FETCH_MODULES_URL: `${API_BASE_URL}/admin/module-hierarchy`,
  SAVE_PERMISSIONS_URL: `${API_BASE_URL}/admin/permissions`,
  FETCH_ROLE_PERMISSIONS_URL: `${API_BASE_URL}/admin/permissions`,
  UPDATE_STAFF_URL: `${API_BASE_URL}/admin/staff`,
  DELETE_STAFF_URL: `${API_BASE_URL}/admin/staff`,
  GET_RECENT_USERS_WITH_SEARCH_URL: `${API_BASE_URL}/admin/get-recent-users`,

  GET_ALL_NOTIFICATION_TYPES_URL: `${API_BASE_URL}/admin/notification-types`,
  CREATE_EMAIL_TEMPLATE_URL: `${API_BASE_URL}/admin/email-template`,
  GET_EMAIL_TEMPLATES_URL: `${API_BASE_URL}/admin/email-template`,
  DELETE_EMAIL_TEMPLATE_URL: `${API_BASE_URL}/admin/email-template`,
  UPDATE_EMAIL_TEMPLATE_URL: `${API_BASE_URL}/admin/email-template`,
  GET_PURCHASE_REPORT_URL: `${API_BASE_URL}/admin/report/purchase`,
  GET_PURCHASE_ORDER_REPORT_URL: `${API_BASE_URL}/admin/report/purchase-order`,
  GET_PURCHASE_RETURN_REPORT_URL: `${API_BASE_URL}/admin/report/debit-note`,
  GET_QUOTATION_REPORT_URL: `${API_BASE_URL}/admin/report/quotation`,
  GET_SALES_REPORT_URL: `${API_BASE_URL}/admin/report/sales`,
  GET_SALES_RETURN_REPORT_URL: `${API_BASE_URL}/admin/report/sales-return`,
  GET_DASHBOARD_DATA_URL: `${API_BASE_URL}/admin/dashboard`,
  GET_INCOME_REPORT_URL: `${API_BASE_URL}/admin/report/income`,
  GET_EXPENSE_REPORT_URL: `${API_BASE_URL}/admin/report/expense`,
  GET_INVENTORY_REPORT_URL: `${API_BASE_URL}/admin/report/inventory`,
  GET_LOW_STOCK_REPORT_URL: `${API_BASE_URL}/admin/report/low-stock`,
  GET_OUT_OF_STOCK_STOCK_REPORT_URL: `${API_BASE_URL}/admin/report/out-of-stock`,

  // Expenses
  CREATE_NEW_EXPENSE_URL: `${API_BASE_URL}/admin/expenses`,
  FETCH_EXPENSES_FOR_LIST_URL: `${API_BASE_URL}/admin/expenses`,
  UPDATE_EXPENSE_URL: `${API_BASE_URL}/admin/expenses`,
  DELETE_EXPENSE_URL: `${API_BASE_URL}/admin/expenses`,
  GET_EXPENSES_DOWNLOAD_REPORT_URL: `${API_BASE_URL}/admin/expenses-download-report`,

  // Assets
  CREATE_ASSET_URL: `${API_BASE_URL}/admin/assets`,
  UPDATE_ASSET_URL: `${API_BASE_URL}/admin/assets`,
  GET_ALL_ASSETS_URL: `${API_BASE_URL}/admin/assets`,
  DELETE_ASSET_URL: `${API_BASE_URL}/admin/assets`,
  GET_ASSET_BY_ID_URL: `${API_BASE_URL}/admin/assets`,
  GET_ASSETS_DOWNLOAD_URL: `${API_BASE_URL}/admin/download-assets`,

  // Expenses Category
  FETCH_EXPENSE_CATEGORIES_FOR_LIST_URL: `${API_BASE_URL}/admin/expense-category`,
  CREATE_NEW_EXPENSE_CATEGORY_URL: `${API_BASE_URL}/admin/expense-category`,
  UPDATE_EXPENSE_CATEGORY_URL: `${API_BASE_URL}/admin/expense-category`,
  DELETE_EXPENSE_CATEGORY_URL: `${API_BASE_URL}/admin/expense-category`,

  // Petty Cash
  PETTY_CASH_LIST_URL: `${API_BASE_URL}/admin/petty-cash`,
  ADD_MOUNT_TO_PETTY_CASH_URL: `${API_BASE_URL}/admin/petty-cash`,
  RETURN_AMOUNT_TO_PETTY_CASH_URL: `${API_BASE_URL}/admin/petty-cash`,
  FETCH_PETTYCASH_TRANSACTION_LIST_URL: `${API_BASE_URL}/admin/petty-cash-transaction`,
  GET_PETTYCASH_DOWNLOAD_REPORT_URL: `${API_BASE_URL}/admin/pettycash-download-report`,

  CONFIGURE_INVOICE_NUMBER_URL: `${API_BASE_URL}/admin/create-general-settings`,
  FETCH_NEXT_INVOICE_NO_URL: `${API_BASE_URL}/admin/invoices/next-number`,
  FETCH_BANK_TRANSACTION_LIST_URL: `${API_BASE_URL}/admin/bank-transactions`,
  FETCH_EXPENSE_CATEGORIES_WITH_SEARCH_URL: `${API_BASE_URL}/admin/expense-category-minimal`,
  FETCH_BANKING_CHART_URL: `${API_BASE_URL}/admin/bank-petty-chart`,
  FETCH_BANK_ACCOUNT_WITH_BALANCE_URL: `${API_BASE_URL}/admin/bank-petty`,
  FETCH_TRANSACTIONS_FOR_RECONCILIATION_URL: `${API_BASE_URL}/admin/bank-transactions-reconcile`,
  RECONCILE_TRANSACTION_URL: `${API_BASE_URL}/admin/bank-reconcile`,
  FETCH_TRANSACTIONS_FOR_RECONCILIATION_DOWNLOAD_URL: `${API_BASE_URL}/admin/reconciliation-download-report`,
  GET_TRANSACTIONS_DOWNLOAD_REPORT_URL: `${API_BASE_URL}/admin/transactions-download-report`,

  CREATE_CUSTOM_FIELD_URL: `${API_BASE_URL}/admin/custom-fields`,
  FETCH_COUSTOM_FIELDS_URL: `${API_BASE_URL}/admin/custom-fields`,
  UPDATE_CUSTOM_FIELD_URL: `${API_BASE_URL}/admin/custom-fields`,
  DELETE_CUSTOM_FIELD_URL: `${API_BASE_URL}/admin/custom-fields`,
  FETCH_CUSTOM_FIELDS_URL: `${API_BASE_URL}/admin/custom-field-data-types `,

  CREATE_AUTOMATIC_REMINDER_URL: `${API_BASE_URL}/reminders/create-reminder `,
  CREATE_REMINDER_URL: `${API_BASE_URL}/reminders/create-reminder `,
  FETCH_REMINDERS_URL: `${API_BASE_URL}/reminders/get-reminders`,
  UPDATE_REMINDER_URL: `${API_BASE_URL}/reminders/update-reminder`,
  DELETE_REMINDER_URL: `${API_BASE_URL}/reminders/delete-reminder`,
  PLACE_HOLDER_API_URL: `${API_BASE_URL}/reminders/invoice-placeholders`,

  UPDATE_GENERAL_SETTINGS_URL: `${API_BASE_URL}/admin/create-general-settings`,
  GET_GENERAL_SETTINGS_URL: `${API_BASE_URL}/admin/general-settings-list`,
  FETCH_USERS_BY_ROLE_WITH_SEARCH_URL: `${API_BASE_URL}/admin/user-by-role`,
  UPDATE_QUOTATION_STATUS_URL: `${API_BASE_URL}/admin/quotations-status`,
  SEND_QUOTATION_MAIL_URL: `${API_BASE_URL}/admin/quotations/mail`,
  FETCH_TRANSACTION_DETAILS_URL: `${API_BASE_URL}/admin/bank-transactions-details`,
  FETCH_QUOTATION_PLACEHOLDERS_URL: `${API_BASE_URL}/reminders/quotation-placeholders`,
  CREATE_NEW_QUOTATION_REMINDER_URL: `${API_BASE_URL}/reminders/create-reminder-quotation`,
  UPDATE_QUOTATION_REMINDER_URL: `${API_BASE_URL}/reminders/update-reminder-quotation`,

  CREATE_BOM: `${API_BASE_URL}/admin/bom`,
  GET_BOM: `${API_BASE_URL}/admin/bom`,
  APPROVE_BOM: `${API_BASE_URL}/admin/approve_bom`,
  REVIEW_BOM: `${API_BASE_URL}/admin/review_bom`,
  RE_REVISON: `${API_BASE_URL}/admin/re_revison_bom`,


  CREATE_WORKFLOW_URL: `${API_BASE_URL}/admin/work-flow-chart`,
  GET_WORKFLOW_DATA: `${API_BASE_URL}/admin/get_work-flow-chart`,

  //Get Bom and Workflow for QUatation
  GET_BOM_AND_WORKFLOW_QUOTATION: `${API_BASE_URL}/admin/get-bom-workflow`,

  // Instrument CRUD
  FETCH_INSTRUMENT_LIST_URL: `${API_BASE_URL}/admin/getinstrumentData`,
  UPDATE_INSTRUMENT_URL: `${API_BASE_URL}/admin/update-instrument`,
  CREATE_INSTRUMENT_URL: `${API_BASE_URL}/admin/createInstrument`,
  DELETE_INSTRUMENT_URL: `${API_BASE_URL}/admin/deleteInstrument`,
  GET_RECENT_INSTRUMENTS_WITH_SEARCH_URL: `${API_BASE_URL}/admin/get-recent-instruments`,

  // For Sale Order Product Availabilty Check
  CHECK_PRODUCT_AVAILABILITY_URL: `${API_BASE_URL}/admin/check-product-availability`,

  // For Purchase order from Sale Order inufficent data
  GET_INSUFFICIENT_DATA: `${API_BASE_URL}/admin/get-insufficient-data`,

  // Get Inventory Log
  GET_INVENTORY_LOG: `${API_BASE_URL}/admin/get-inventory-log`,
  GET_PRODUCT_INVENTORY_LOGS_URL: `${API_BASE_URL}/admin/product-inventory-logs`,
  GET_DECREASED_GRN_HISTORY_URL: `${API_BASE_URL}/admin/decreased-grn-history`,
  GET_MOVING_PRODUCT_REPORT: `${API_BASE_URL}/admin/moving-products`,
  // MRIN Routes
  GET_ALL_SALEORDER_MRIN: `${API_BASE_URL}/admin/get-saleorder-mrin`,
  GET_SALEORDERITEM_BYID_MRIN: `${API_BASE_URL}/admin/get-saleorderitem-mrin`,
  GET_DATA_CREATE_MRIN: `${API_BASE_URL}/admin/get-data-create-mrin`,
  GET_INVENTORYLOG_WITH_GRN: `${API_BASE_URL}/admin/get-inventorylog-grn`,
  CREATE_MRIN_NUMBER: `${API_BASE_URL}/admin/create-mrin`,
  UPDATE_MRIN: `${API_BASE_URL}/admin/update-mrin`,
  FETCH_PRODUCTION_MRIN: `${API_BASE_URL}/admin/get-production-mrin`,
  FETCH_RECEIVE_MRIN: `${API_BASE_URL}/admin/get-received-mrin`,
  FETCH_APPROVAL_MRIN: `${API_BASE_URL}/admin/get-approval-mrin`,
  FETCH_ISSUE_MRIN: `${API_BASE_URL}/admin/get-issue-mrin`,
  GET_MRIN_BY_ID: `${API_BASE_URL}/admin/get-mrin`,
  APPROVE_MRIN: `${API_BASE_URL}/admin/approve-mrin`,
  RECEIVED_MRIN: `${API_BASE_URL}/admin/received-mrin`,
  RECEIVED_Approve_MRIN: `${API_BASE_URL}/admin/received-approved-mrin`,
  FETCH_MRIN_WITH_SEARCH_URL: `${API_BASE_URL}/admin/mrinsrecent`,
  DELETE_MRIN: `${API_BASE_URL}/admin/mrin`,

  // For Route Card
  CREATE_ROUTE_CARD: `${API_BASE_URL}/admin/get-mrin-route-card`,
  GET_MRIN_ROUTE_CARD: `${API_BASE_URL}/admin/get-mrin-route-card`,
  GET_STAFF_ROUTE_CARD: `${API_BASE_URL}/admin/get-staff-route-card`,
  SAVE_ROUTE_CARD: `${API_BASE_URL}/admin/save-route-card`,
  GET_USER_ROLE: `${API_BASE_URL}/admin/get-user-role`,

  // Excess Issue Note
  CREATE_EXCESS_ISSUE_URL: `${API_BASE_URL}/admin/excess-issue-note`,
  GET_EXCESS_ISSUE_URL: `${API_BASE_URL}/admin/excess-issue-notes`,
  GET_EXCESS_ISSUE_PENDINGS_URL: `${API_BASE_URL}/admin/excess-issue-pendings`,
  DELETE_EXCESS_ISSUE_URL: `${API_BASE_URL}/admin/excess-issue-note`,
  FETCH_EXCESS_ISSUE_DETAILS_URL: `${API_BASE_URL}/admin/excess-issue-note`,
  UPDATE_EXCESS_ISSUE_URL: `${API_BASE_URL}/admin/excess-issue-note`,
  GET_INVENTORYLOG_WITH_GRN_EXCESS_URL: `${API_BASE_URL}/admin/get-inventorylog-grn-excess`,
  // UPDATE_STORE_EIN: `${API_BASE_URL}/admin/store`,
  ACCEPT_EIN_ITEM_URL: `${API_BASE_URL}/admin/ein-accept-item`,
  SCRAP_EIN_ITEM_URL: `${API_BASE_URL}/admin/ein-scrap-item`,
  VIEW_EIN_URL: `${API_BASE_URL}/admin/view-ein`,
  GET_EIN_DOWNLOAD_REPORT_URL: `${API_BASE_URL}/admin/ein-download-report`,
  FETCH_SCRAP_LOGS: `${API_BASE_URL}/admin/scrap-logs`,
  FETCH_MRIN_EIN: `${API_BASE_URL}/admin/mrins-ein`,


  // FInal Goods Routes
  GET_FINAL_GOODS_URL: `${API_BASE_URL}/admin/final-goods-list`,
  GET_FINAL_GOOD_LOG: `${API_BASE_URL}/admin/final-goods-log`,

  // Invoice Template Routes
  FETCH_SALE_ORDERS_URL: `${API_BASE_URL}/admin/sale-orders-invoice`,
  FETCH_MRIN_DETAILS_URL: `${API_BASE_URL}/admin/mrin-details-invoice`,
  FETCH_AVAILABLE_QTY_URL: `${API_BASE_URL}/admin/available-qty-invoice`,


  //PGRN MODULE
  GET_PRODUCT_PGRN: `${API_BASE_URL}/admin/get-product-pgrn`,
  CREATE_PGRN: `${API_BASE_URL}/admin/create-pgrn`,
  GET_ALL_PGRN: `${API_BASE_URL}/admin/get-all-pgrn`,
  GET_ALL_PGRN_REVIEW: `${API_BASE_URL}/admin/get-all-pgrn-review`,
  GET_PGRN_DATA: `${API_BASE_URL}/admin/get-pgrn-data`,
  GET_PGRN_ACCEPT: `${API_BASE_URL}/admin/get-pgrn-accept`,
  UPDATE_PGRN_DATA: `${API_BASE_URL}/admin/update-pgrn-data`,
  GET_PENDING_PGRN: `${API_BASE_URL}/admin/get-pending-pgrn`,
  REVIEW_PGRN: `${API_BASE_URL}/admin/review-pgrn`,
  ACCEPT_PGRN: `${API_BASE_URL}/admin/accept-pgrn`,
  GET_PGRN_DOWNLOAD_REPORT_URL: `${API_BASE_URL}/admin/pgrn-download-report`,

  // Trash Api
  GET_ALL_TRASH: `${API_BASE_URL}/admin/get-all-tash`,
  DELETE_TRASH: `${API_BASE_URL}/admin/delete-trash`,

  //Tools and Machines 
  // Tools
  MAKE_REQUEST_TOOL: `${API_BASE_URL}/admin/tool-request`,
  UPDATE_REQUEST_TOOL: `${API_BASE_URL}/admin/update-tool-request`,
  GET_ALL_TOOLS: `${API_BASE_URL}/admin/get-all-tools`,
  DELETE_TOOLS: `${API_BASE_URL}/admin/delete-tools`,

  // Assets
  MAKE_REQUEST_ASSETS: `${API_BASE_URL}/admin/assets-request`,
  UPDATE_REQUEST_ASSETS: `${API_BASE_URL}/admin/update-assets-request`,
  GET_ALL_ASSETS: `${API_BASE_URL}/admin/get-all-assets`,
  DELETE_ASSETS: `${API_BASE_URL}/admin/delete-assets`,

  // Machines
  MAKE_REQUEST_MACHINES: `${API_BASE_URL}/admin/machines-request`,
  UPDATE_REQUEST_MACHINES: `${API_BASE_URL}/admin/update-machines-request`,
  GET_ALL_MACHINES: `${API_BASE_URL}/admin/get-all-machines`,
  DELETE_MACHINES: `${API_BASE_URL}/admin/delete-machines`,

  // Pending Request
  GET_ALL_PENDING_REQUESTS: `${API_BASE_URL}/admin/pending-requests`,
  ACCEPT_PENDING_REQUEST: `${API_BASE_URL}/admin/accept-request`,
  DELETE_PENDING_REQUEST: `${API_BASE_URL}/admin/delete-request`,

  // Instrument
  MAKE_REQUEST_INSTRUMENT: `${API_BASE_URL}/admin/instrument-request`,
  GET_ALL_INSTRUMENTS: `${API_BASE_URL}/admin/get-all-instruments`,

  // Issue Tools
  GET_ALL_COMPLETED_REQUESTS: `${API_BASE_URL}/admin/completed-requests`,
  ISSUE_TOOL_MACHINE: `${API_BASE_URL}/admin/issue-tool-machines`,
  RESTOCK_TOOL_MACHINE: `${API_BASE_URL}/admin/restock-tool-machines`,

  // Helper
  GET_PENDING_COUNTS: `${API_BASE_URL}/admin/pending-counts`,
  GET_NEXT_DOC_ID: `${API_BASE_URL}/admin/next-id`,
  GET_CURRENCY_UPDATE_STATUS_URL: `${API_BASE_URL}/admin/outdatedCurrency`,

  // Customer voucher
  GET_CUSTOMERS_WITH_VOUCHER_URL: `${API_BASE_URL}/admin/vouchers`,
  ADD_VOUCHER_URL: `${API_BASE_URL}/admin/add`,
  GET_CUSTOMER_VOUCHER_URL: `${API_BASE_URL}/admin/voucher`,
  USE_VOUCHER_PAYMENT_URL: `${API_BASE_URL}/admin/use-payment`,

  // Supplier voucher
  GET_SUPPLIERS_WITH_VOUCHER_URL: `${API_BASE_URL}/admin/supplier-vouchers`,
  ADD_SUPPLIER_VOUCHER_URL: `${API_BASE_URL}/admin/supplier-voucher/add`,
  GET_SUPPLIER_VOUCHER_URL: `${API_BASE_URL}/admin/supplier-voucher`,
  USE_SUPPLIER_VOUCHER_PAYMENT_URL: `${API_BASE_URL}/admin/supplier-voucher/use-payment`,

  // Spare Module
  SPARE_CONTROLLERS: `${API_BASE_URL}/admin/spare`,
  SPARE_DOWNLOAD: `${API_BASE_URL}/admin/spare/download`,
  SPARE_REQUEST_CONTROLLER: `${API_BASE_URL}/admin/spare-request`,
  SPARE_REQUEST_ACCEPT: `${API_BASE_URL}/admin/spare-request-accept`,
  SPARE_PURCHASE: `${API_BASE_URL}/admin/spare-purchase`,

  // ==================== Spare GRN ====================

// List spare purchases available for GRN creation (with filters/pagination)
SPARE_PURCHASE_FOR_GRN: `${API_BASE_URL}/admin/spare-purchase-for-grn`,

// Single spare purchase with remainingQty per spare line
GET_SPARE_PURCHASE_DETAILS_URL: `${API_BASE_URL}/admin/spare-purchase-for-grn`,

// GRN history for a given spare purchase — append /:purchaseId
FETCH_SPARE_GRNS_BY_PURCHASE_URL: `${API_BASE_URL}/admin/spare-grn/by-purchase`,

// Single GRN by id — append /:id (used in EditSpareGrn)
GET_SPARE_GRN_BY_ID_URL: `${API_BASE_URL}/admin/spare-grn`,

// Create GRN (POST)
CREATE_SPARE_GRN_URL: `${API_BASE_URL}/admin/spare-grn`,

// Update GRN — append /:id (PUT)
UPDATE_SPARE_GRN_URL: `${API_BASE_URL}/admin/spare-grn`,

// Delete GRN — append /:id (DELETE)
DELETE_SPARE_GRN_URL: `${API_BASE_URL}/admin/spare-grn`,

// Next GRN doc number (SGRN-xxxxxx) — append /SGRN, mirrors GET_NEXT_DOC_ID/GRN
GET_NEXT_SPARE_GRN_DOC_ID: `${API_BASE_URL}/admin/next-doc-id`,
MOVE_SPARE_TO_STOCK: `${API_BASE_URL}/admin/move-spare-to-stock`,

// Spare stock contoller
GET_ALL_SPARE_INVENTORY:`${API_BASE_URL}/admin/get-all-spare-inventory`,
DOWNLOAD_SPARE_INVENTORY:`${API_BASE_URL}/admin/download-spare-inventory`,
GET_SPARE_STOCK_TRANSACTIONS:`${API_BASE_URL}/admin/get-inventory-transaction`,
SPARE_ISSUE_CONTROLLER:`${API_BASE_URL}/admin/issue-spare-for-request`,

// Mail Notification
SEND_MAIL_NOTIFICATION:`${API_BASE_URL}/admin/post-mail`

};

export default Constants;
