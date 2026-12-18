require('dotenv').config();
const mongoose = require('mongoose');
const Module = require('./models/Module'); // Adjust path if needed

// MongoDB connection
// mongoose.connect('mongodb://localhost:27017/kanakku', {
//   useNewUrlParser: true,
//   useUnifiedTopology: true,
// });

mongoose.connect(process.env.MONGO_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
});

const seedModules = async () => {
  try {
    // Clear old records
    await Module.deleteMany({});

    // Module hierarchy with parent and child relationships
    const moduleHierarchy = [
      {
        moduleName: "Main",
        moduleSlug: "main",
        children: [
          { moduleName: "Dashboard", moduleSlug: "dashboard" },
        ],
      },

      // =========================
      // Inventory & Sales
      // =========================
      {
        moduleName: "Inventory & Sales",
        moduleSlug: "inventory-sales",
        children: [
          { moduleName: "Product / Services", moduleSlug: "product-services" },
          { moduleName: "Products", moduleSlug: "product-services" },
          { moduleName: "Categories", moduleSlug: "product-services" },
          { moduleName: "Brands", moduleSlug: "product-services" },
          { moduleName: "Units", moduleSlug: "product-services" },
          { moduleName: "Inventory", moduleSlug: "inventory" },
          { moduleName: "FG Stock", moduleSlug: "fg-stock" },
          { moduleName: "BOM", moduleSlug: "bom" },
          { moduleName: "BOM Review", moduleSlug: "bom-review" },
          { moduleName: "BOM Approve", moduleSlug: "bom-approve" },
          { moduleName: "Work Flow Chart", moduleSlug: "work-flow-chart" },
          // { moduleName: "Quotations", moduleSlug: "quotations" },
          { moduleName: "Sale Orders", moduleSlug: "sales-order" },
          { moduleName: "MRIN", moduleSlug: "mrin" },
          { moduleName: "MRIN List", moduleSlug: "mrin-list" },
          { moduleName: "MRIN Production", moduleSlug: "mrin-production" },
          { moduleName: "MRIN Received", moduleSlug: "mrin-received" },
          { moduleName: "MRIN Issue", moduleSlug: "mrin-issue" },
          { moduleName: "MRIN Approval", moduleSlug: "mrin-approval" },
          { moduleName: "Route Card", moduleSlug: "route-card" },
          { moduleName: "Production Flow", moduleSlug: "production-flow" },
          { moduleName: "Testing Flow", moduleSlug: "testing-flow" },
          { moduleName: "Excess Issue Note", moduleSlug: "excess-issue" },
          { moduleName: "Store", moduleSlug: "store" },
          { moduleName: "Invoices", moduleSlug: "invoices" },
          { moduleName: "PGRN", moduleSlug: "pgrn" },
          { moduleName: "PGRN List", moduleSlug: "pgrn-list" },
          { moduleName: "PGRN Pending", moduleSlug: "pgrn-pending" },
          { moduleName: "Customers", moduleSlug: "customers" },
          { moduleName: "Credit Notes", moduleSlug: "credit-notes" },
          // { moduleName: "Delivery Challans", moduleSlug: "delivery-challans" },
          // { moduleName: "Trash", moduleSlug: "trash" },
          { moduleName: "Scrapped", moduleSlug: "scrapped" },
        ],
      },

      // =========================
      // Tools and Machinery
      // =========================
      {
        moduleName: "Tools and Machinery",
        moduleSlug: "tools-machines",
        children: [
          { moduleName: "Tools", moduleSlug: "tools" },
          { moduleName: "Machines", moduleSlug: "machines" },
          { moduleName: "Assets", moduleSlug: "assets" },
          { moduleName: "Instruments", moduleSlug: "instruments" },
          { moduleName: "Accept Tools", moduleSlug: "accept-tools" },
          { moduleName: "Issue Tools", moduleSlug: "issue-tools" },
        ],
      },

      // =========================
      // Critical Spare
      // =========================
      {
        moduleName: "Critical Spare",
        moduleSlug: "spare",
        children: [
          { moduleName: "Spare List", moduleSlug: "spare-list" },
          { moduleName: "Spare Request", moduleSlug: "spare-request" },
          { moduleName: "Spare Request Accept", moduleSlug: "spare-accept-list" },
          { moduleName: "Purchase Spare", moduleSlug: "spare-purchase-list" },
          { moduleName: "Spare GRN", moduleSlug: "spare-grn-list" },
          { moduleName: "Spare Stock", moduleSlug: "spare-stock-list" },
          { moduleName: "Spare Issue", moduleSlug: "spare-issue-list" },
        ],
      },

      // =========================
      // Purchases
      // =========================
      {
        moduleName: "Purchases",
        moduleSlug: "purchases",
        children: [
          { moduleName: "Purchases", moduleSlug: "purchase-list" },
          { moduleName: "GRN", moduleSlug: "grn-list" },
          { moduleName: "GRN Pendings", moduleSlug: "grn-pendings" },
          { moduleName: "IIR", moduleSlug: "iir" },
          { moduleName: "IIR Approval", moduleSlug: "iir-approve" },
          // { moduleName: "Quality Testing", moduleSlug: "quality-testing" },
          { moduleName: "Purchases Pendings", moduleSlug: "purchases-pendings" },
          { moduleName: "Purchase Orders", moduleSlug: "purchase-orders" },
          { moduleName: "Debit Notes", moduleSlug: "debit-notes" },
          { moduleName: "Suppliers", moduleSlug: "suppliers" },
        ],
      },

      // =========================
      // Finance & Accounts
      // =========================
      {
        moduleName: "Finance & Accounts",
        moduleSlug: "finance",
        children: [
          { moduleName: "Customer Payments", moduleSlug: "customer-payments" },
          { moduleName: "Supplier Payments", moduleSlug: "supplier-payments" },
          { moduleName: "Banking", moduleSlug: "expenses" },
          { moduleName: "Expenses", moduleSlug: "expenses" },
          { moduleName: "Transactions", moduleSlug: "expenses" },
          { moduleName: "Petty Cash", moduleSlug: "expenses" },
        ],
      },

      // =========================
      // Roles & Permissions
      // =========================
      {
        moduleName: "Roles & Permissions",
        moduleSlug: "manage-users",
        children: [
          { moduleName: "Users", moduleSlug: "manage-users" },
          { moduleName: "Roles & Permissions", moduleSlug: "manage-users" },
        ],
      },

      // =========================
      // Reports
      // =========================
      {
        moduleName: "Reports",
        moduleSlug: "reports",
        children: [
          // Transaction Reports
          { moduleName: "Transaction Reports", moduleSlug: "transaction-reports" },
          { moduleName: "Sales", moduleSlug: "transaction-reports" },
          { moduleName: "Sales Return", moduleSlug: "transaction-reports" },
          { moduleName: "Purchase", moduleSlug: "transaction-reports" },
          { moduleName: "Purchase Order", moduleSlug: "transaction-reports" },
          { moduleName: "Purchase Return", moduleSlug: "transaction-reports" },

          // Accounting Reports
          { moduleName: "Accounting Reports", moduleSlug: "accounting-reports" },
          { moduleName: "Income", moduleSlug: "accounting-reports" },
          { moduleName: "Expense", moduleSlug: "accounting-reports" },

          // Inventory Reports
          { moduleName: "Inventory Reports", moduleSlug: "item-reports" },
          { moduleName: "Inventory", moduleSlug: "item-reports" },
          { moduleName: "Low Stock", moduleSlug: "item-reports" },
          { moduleName: "Out of Stock", moduleSlug: "item-reports" },
        ],
      },

      // =========================
      // Settings & Configurations
      // =========================
      {
        moduleName: "Settings & Configurations",
        moduleSlug: "settings",
        children: [
          { moduleName: "General Settings", moduleSlug: "general-settings" },
          { moduleName: "Account", moduleSlug: "general-settings" },
          { moduleName: "Website Settings", moduleSlug: "website-settings" },
          { moduleName: "Company Settings", moduleSlug: "website-settings" },
          { moduleName: "Localization Settings", moduleSlug: "website-settings" },
          { moduleName: "System Settings", moduleSlug: "system-settings" },
          { moduleName: "Email Settings", moduleSlug: "system-settings" },
          { moduleName: "Email Templates", moduleSlug: "system-settings" },
          { moduleName: "Signatures", moduleSlug: "system-settings" },
          { moduleName: "Finance Settings", moduleSlug: "finance-settings" },
          { moduleName: "Bank Accounts", moduleSlug: "finance-settings" },
          { moduleName: "Tax Rates", moduleSlug: "finance-settings" },
          { moduleName: "Tax Groups", moduleSlug: "finance-settings" },
          { moduleName: "Currencies", moduleSlug: "finance-settings" },
          { moduleName: "Module Settings", moduleSlug: "module-settings" },
          { moduleName: "Expense", moduleSlug: "module-settings" },
          { moduleName: "Master Settings", moduleSlug: "master-settings" },
          { moduleName: "Sample Masters", moduleSlug: "master-settings" },
          { moduleName: "PDF Format", moduleSlug: "master-settings" },
        ],
      },
    ];

    // Insert parent and child modules
    for (const moduleItem of moduleHierarchy) {
      const parent = await Module.create({
        moduleName: moduleItem.moduleName,
        moduleSlug: moduleItem.moduleSlug,
        userType: 1
      });

      if (moduleItem.children?.length) {
        const children = moduleItem.children.map(child => ({
          moduleName: child.moduleName,
          moduleSlug: child.moduleSlug,
          parentId: parent._id,
          userType: 1
        }));
        await Module.insertMany(children);
      }
    }

    console.log('Modules seeded successfully!');
    process.exit(0);
  } catch (error) {
    console.error('Error seeding modules:', error);
    process.exit(1);
  }
};

seedModules();