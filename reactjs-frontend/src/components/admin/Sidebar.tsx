import {useState, useMemo, useEffect} from "react";
import {NavLink, useLocation, useNavigate, Link} from "react-router-dom";
import {
    MdInventory,
    MdReceiptLong, 
    MdSecurity
} from "react-icons/md";
// import { BiReceipt } from "react-icons/bi";
import {IoReceiptOutline} from "react-icons/io5";
import {SiScrapy} from "react-icons/si";
import {
    Home,
    ChevronDown,
    Box,
    Settings,
    ShoppingBag,
    Users,
    CircleDollarSignIcon,
    // Settings2,
    Cpu,
    // GlobeIcon,
    // BarChart2,
    ChartCandlestick,
    // ChartArea,
    Plus,
    HistoryIcon,
    LandmarkIcon,
    Workflow,
    Store,
    BaggageClaim,
    Network,
    NotebookText,
    ScrollText,
    Layers3Icon,
    // Trash2,
    HandCoinsIcon,
    CreditCardIcon,
    ReceiptIndianRupee
} from "lucide-react";
import {useSelector} from "react-redux";
import type {RootState} from "@store/index";
import type {
    NavCollapsibleItem,
    NavItemType,
    NavLinkItem,
} from "@models/sidebar";
import type {PermissionSet} from "@models/permissions";
import BottomBar from "./layouts/BottomBar";
import {isWithinInterval, endOfMonth, subDays} from "date-fns";
import axios from "axios";
import Constants from "@constants/api";

const shouldShowBanner = () => {
    const today = new Date();
    const end = endOfMonth(today);
    const start = subDays(end, 2);

    return isWithinInterval(today, {start, end});
};

// --- Navigation Data Structure ---
const navItems: NavItemType[] = [
    // { type: "header", title: "Main", slug: "main" },
    {
        type: "link",
        to: "/admin",
        icon: <Home size={16} />,
        title: "Dashboard",
        slug: "dashboard",
    },
    {type: "header", title: "Inventory & Sales", slug: "inventory-sales"},
    {
        type: "collapsible",
        id: "products",
        icon: <Box size={16} />,
        title: "Product",
        slug: "product-services",
        children: [
            {
                type: "link",
                to: "/admin/products",
                title: "Products",
                slug: "product-services",
                addPath: "/admin/products/new",
            },
            {
                type: "link",
                to: "/admin/categories",
                title: "Categories",
                slug: "product-services",
            },

            // {
            //     type: "link",
            //     to: "/admin/brands",
            //     title: "Brands",
            //     slug: "product-services",
            // },
            {
                type: "link",
                to: "/admin/units",
                title: "Units",
                slug: "product-services",
            },
        ],
    },
    {
        type: "link",
        to: "/admin/inventory",
        icon: <MdInventory size={16} />,
        title: "Inventory",
        slug: "inventory",
    },
    {
        type: "link",
        to: "/admin/final-goods",
        icon: <MdInventory size={16} />,
        title: "FG Stock",
        slug: "fg-stock",
    },
    {
        type: "collapsible",
        id: "bom",
        icon: <Box size={16} />,
        title: "BOM",
        slug: "bom",
        children: [
            {
                type: "link",
                to: "/admin/bom",
                title: "BOM",
                slug: "bom",
            },
            {
                type: "link",
                to: "/admin/bom-review",
                title: "BOM Review",
                slug: "bom-review",
            },
            {
                type: "link",
                to: "/admin/bom-approve",
                title: "BOM Approve",
                slug: "bom-approve",
            },
        ],
    },
    {
        type: "link",
        to: "/admin/work-flow-chart",
        icon: <Workflow size={16} />,
        title: "Work Flow Chart",
        slug: "work-flow-chart",
    },
    // {
    //     type: "link",
    //     to: "/admin/quotations",
    //     icon: <BiReceipt size={16} />,
    //     title: "Quotations",
    //     slug: "quotations",
    //     addPath: "/admin/quotations/new",
    // },
    {
        type: "link",
        to: "/admin/sale-order",
        icon: <Store size={16} />,
        title: "Sale Orders",
        slug: "sales-order",
        addPath: "/admin/sale-order/new",
    },
    {
        type: "collapsible",
        id: "mrin",
        icon: <BaggageClaim size={16} />,
        title: "MRIN",
        slug: "mrin",
        children: [
            {
                type: "link",
                to: "/admin/mrin-list",
                title: "MRIN",
                slug: "mrin-list",
            },
            {
                type: "link",
                to: "/admin/mrin-approval",
                title: "TDO Approval",
                slug: "mrin-approval",
            },
            
            {
                type: "link",
                to: "/admin/mrin-issue",
                title: "MRIN Issue",
                slug: "mrin-issue",
            },
            {
                type: "link",
                to: "/admin/mrin-received",
                title: "MRIN Received",
                slug: "mrin-received",
            },
            {
                type: "link",
                to: "/admin/mrin-production",
                title: "MRIN Approval",
                slug: "mrin-production",
            },
            
        ],
    },
    {
        type: "collapsible",
        id: "route-card",
        icon: <Network size={16} />,
        title: "Route Card",
        slug: "route-card",
        children: [
            {
                type: "link",
                to: "/admin/route-card",
                title: "Production Flow",
                slug: "production-flow",
            },
            {
                type: "link",
                to: "/admin/route-test",
                title: "Testing Flow",
                slug: "testing-flow",
            },
        ],
    },

    {
        type: "link",
        to: "/admin/excess-issues",
        icon: <NotebookText size={16} />,
        title: "Excess Issue Note",
        slug: "excess-issue",
        addPath: "/admin/excess-issues/new",
    },
    {
        type: "link",
        to: "/admin/store",
        icon: <ScrollText size={16} />,
        title: "Store",
        slug: "store",
    },
    {
        type: "link",
        to: "/admin/invoices",
        icon: <IoReceiptOutline size={16} />,
        title: "Invoices",
        slug: "invoices",
        addPath: "/admin/invoices/create-invoice",
    },
    // {
    //     type: "collapsible",
    //     id: "invoices",
    //     icon: <IoReceiptOutline size={16} />,
    //     title: "Invoices",
    //     slug: "invoices",
    //     children: [
    //         {
    //             type: "link",
    //             to: "/admin/invoices",
    //             title: "Invoices",
    //             slug: "invoices",
    //             addPath: "/admin/invoices/create-invoice",
    //         },
    //         // {  / Services
    //         //     type: "link",
    //         //     to: "/admin/invoice-templates",
    //         //     title: "Invoice Templates",
    //         //     slug: "invoices",
    //         // },
    //     ],
    // },
    {
        type: "collapsible",
        id: "PGRN",
        icon: <Network size={16} />,
        title: "PGRN",
        slug: "pgrn",
        children: [
            {
                type: "link",
                to: "/admin/pgrn-list",
                title: "PGRN List",
                slug: "pgrn-list",
            },
            {
                type: "link",
                to: "/admin/pgrn-review-list",
                title: "PGRN Review",
                slug: "pgrn-review-list",
            },
            {
                type: "link",
                to: "/admin/pgrn-pending",
                title: "PGRN Pending",
                slug: "pgrn-pending",
            },
        ],
    },
    {
        type: "link",
        to: "/admin/customers",
        icon: <Users size={16} />,
        title: "Customers",
        slug: "customers",
        addPath: "/admin/customers/new",
    },
    {
        type: "link",
        to: "/admin/credit-notes",
        icon: <MdReceiptLong size={16} />,
        title: "Credit Notes",
        slug: "credit-notes",
        addPath: "/admin/credit-notes/new",
    },
    // {
    //     type: "link",
    //     to: "/admin/quotations",
    //     icon: <BiReceipt size={16} />,
    //     title: "Quotations",
    //     slug: "quotations",
    //     addPath: "/admin/quotations/new",
    // },
    // {
    //     type: "link",
    //     to: "/admin/delivery-challans",
    //     icon: <BiReceipt size={16} />,
    //     title: "Delivery Challans",
    //     slug: "delivery-challans",
    //     addPath: "/admin/delivery-challans/new",
    // },

    // {
    //     type: "link",
    //     to: "/admin/trash",
    //     icon: <Trash2 size={16} />,
    //     title: "Trash",
    //     slug: "trash",
    //     // addPath: "/admin/delivery-challans/new",
    // },
    {
        type: "link",
        to: "/admin/scrapped",
        icon: <SiScrapy size={16} />,
        title: "Scrapped",
        slug: "scrapped",
    },

    // {type: "header", title: "Tools and Machinery", slug: "purchases"},

    // {
    //     type: "collapsible",
    //     id: "TOOLS",
    //     icon: <Network size={16} />,
    //     title: "Tools / Machines",
    //     slug: "tools-machines",
    //     children: [

    //     ],
    // },

    // Critical Spare Module
    {type: "header", title: "Critical Spare", slug: "spare"},

    {
        type: "collapsible",
        id: "CRITICAL-SPARE",
        icon: <Network size={16} />,
        title: "Critical Spare",
        slug: "spare",
        children: [
            {
                type: "link",
                to: "/admin/critical-spare-list",
                title: "Spare List",
                slug: "spare-list",
                // addPath: "/admin/critical-spare/new",
            },
            {
                type: "link",
                to: "/admin/spare-request",
                title: "Material Request",
                slug: "spare-request",
                // addPath: "/admin/critical-spare/new",
            },
            {
                type: "link",
                to: "/admin/spare-accept-list",
                title: "Spare Request Accept",
                slug: "spare-accept-list",
                // addPath: "/admin/critical-spare/new",
            },
            {
                type: "link",
                to: "/admin/spare-purchase-list",
                title: "Purchase Spare",
                slug: "spare-purchase-list",
                // addPath: "/admin/critical-spare/new",
            },
            {
                type: "link",
                to: "/admin/spare-grn-list",
                title: "Spare Grn",
                slug: "spare-grn-list",
                // addPath: "/admin/critical-spare/new",
            },
            {
                type: "link",
                to: "/admin/spare-stock-list",
                title: "Spare Stock",
                slug: "spare-stock-list",
                // addPath: "/admin/critical-spare/new",
            },
            {
                type: "link",
                to: "/admin/spare-issue-list",
                title: "Spare issue",
                slug: "spare-issue-list",
                // addPath: "/admin/critical-spare/new",
            },
        ],
    },


    {type: "header", title: "Purchase", slug: "purchases"},
    {
        type: "collapsible",
        id: "purchases",
        icon: <ShoppingBag size={16} />,
        title: "Purchases",
        slug: "purchases",
        children: [
            {
                type: "link",
                to: "/admin/purchases",
                title: "Purchases",
                slug: "purchase-list",
                // addPath: "/admin/purchases/new",
            },
            {
                type: "link",
                to: "/admin/grn",
                title: "GRN",
                slug: "grn-list",
            },
            {
                type: "link",
                to: "/admin/grn-pendings",
                title: "GRN Pendings",
                slug: "grn-pendings",
            },
            {
                type: "link",
                to: "/admin/grn-approvals",
                title: "GRN Approval",
                slug: "grn-approvals",
            },
            {
                type: "link",
                to: "/admin/iir",
                title: "IIR",
                slug: "iir",
            },
            {
                type: "link",
                to: "/admin/iir-approve",
                title: "IIR Approval",
                slug: "iir-approve",
            },
            // {
            //     type: "link",
            //     to: "/admin/quality-testing",
            //     title: "Quality Testing",
            //     slug: "quality-testing",
            // },
            {
                type: "link",
                to: "/admin/purchases-pendings",
                title: "Purchases Pendings",
                slug: "purchases-pendings",
            },
            {
                type: "link",
                to: "/admin/purchase-orders",
                title: "Purchase Orders",
                slug: "purchase-orders",
                addPath: "/admin/purchase-orders/new",
            },
            {
                type: "link",
                to: "/admin/debit-notes",
                title: "Debit Notes",
                slug: "debit-notes",
                addPath: "/admin/debit-notes/new",
            },
            {
                type: "link",
                to: "/admin/suppliers",
                title: "Suppliers",
                slug: "suppliers",
            },
        ],
    },
    {type: "header", title: "Finance & Accounts", slug: "finance"},
    {
        type: "link",
        to: "/admin/customer-voucher",
        icon: <ReceiptIndianRupee size={16} />,
        title: "Customer Voucher",
        slug: "customer-voucher",
    },
    {
        type: "link",
        to: "/admin/supplier-voucher",
        icon: <ReceiptIndianRupee size={16} />,
        title: "Supplier Voucher",
        slug: "supplier-voucher",
    },
    {
        type: "link",
        to: "/admin/customer-payments",
        icon: <HandCoinsIcon size={16} />,
        title: "Customer Payments",
        slug: "customer-payments",
    },
    {
        type: "link",
        to: "/admin/supplier-payments",
        icon: <CreditCardIcon size={16} />,
        title: "Supplier Payments",
        slug: "supplier-payments",
    },
    {
        type: 'link',
        to: '/admin/banking',
        icon: <LandmarkIcon size={16} />,
        title: 'Banking',
        slug: 'banking'
    },
    {
        type: "link",
        to: "/admin/expenses",
        icon: <CircleDollarSignIcon size={16} />,
        title: "Expenses",
        slug: "expenses",
    },
    {
        type: "link",
        to: "/admin/assets",
        icon: <ChartCandlestick size={16} />,
        title: "Assets",
        slug: "assets",
    },
    {
        type: "link",
        to: "/admin/transactions",
        icon: <HistoryIcon size={16} />,
        title: "Transactions",
        slug: "transactions",
    },
    {
        type: "link",
        to: "/admin/petty-cash",
        icon: <CircleDollarSignIcon size={16} />,
        title: "Petty Cash",
        slug: "petty-cash",
    },
    {type: "header", title: "Roles & Permissions", slug: "manage-users"},
    {
        type: "collapsible",
        id: "roles-permissions",
        icon: <MdSecurity size={16} />,
        title: "Roles & Permissions",
        slug: "manage-users",
        children: [
            {
                type: "link",
                to: "/admin/users",
                title: "Users",
                slug: "users",
            },
            {
                type: "link",
                to: "/admin/roles",
                title: "Roles & Permissions",
                slug: "roles",
            },
        ],
    },
    {type: "header", title: "Reports", slug: "reports"},
    // {
    //     type: "collapsible",
    //     id: "transaction-reports",
    //     icon: <BarChart2 size={16} />,
    //     title: "Transaction Reports",
    //     slug: "transaction-reports",
    //     children: [
    //         {
    //             type: "link",
    //             to: "/admin/reports/sales",
    //             title: "Sales",
    //             slug: "transaction-reports",
    //         },
    //         {
    //             type: "link",
    //             to: "/admin/reports/sales-return",
    //             title: "Sales Return",
    //             slug: "transaction-reports",
    //         },
    //         {
    //             type: "link",
    //             to: "/admin/reports/purchase",
    //             title: "Purchase",
    //             slug: "transaction-reports",
    //         },
    //         {
    //             type: "link",
    //             to: "/admin/reports/purchase-order",
    //             title: "Purchase Order",
    //             slug: "transaction-reports",
    //         },
    //         {
    //             type: "link",
    //             to: "/admin/reports/purchase-return",
    //             title: "Purchase Return",
    //             slug: "transaction-reports",
    //         },
    //         // {
    //         //     type: "link",
    //         //     to: "/admin/reports/quotation",
    //         //     title: "Quotation",
    //         //     slug: "transaction-reports",
    //         // },
    //     ],
    // },
    {
        type: "collapsible",
        id: "accounting-reports",
        icon: <ChartCandlestick size={16} />,
        title: "Accounting Reports",
        slug: "accounting-reports",
        children: [
            {
                type: "link",
                to: "/admin/reports/income",
                title: "Income",
                slug: "accounting-reports",
            },
            {
                type: "link",
                to: "/admin/reports/expense",
                title: "Expense",
                slug: "accounting-reports",
            },
        ],
    },
    // {
    //     type: "collapsible",
    //     id: "item-reports",
    //     icon: <ChartArea size={16} />,
    //     title: "Inventory Reports",
    //     slug: "item-reports",
    //     children: [
    //         {
    //             type: "link",
    //             to: "/admin/reports/inventory",
    //             title: "Inventory",
    //             slug: "item-reports",
    //         },
    //         {
    //             type: "link",
    //             to: "/admin/reports/low-stock",
    //             title: "Low Stock",
    //             slug: "item-reports",
    //         },
    //         {
    //             type: "link",
    //             to: "/admin/reports/out-of-stock",
    //             title: "Out of Stock",
    //             slug: "item-reports",
    //         },
    //     ],
    // },
    {type: "header", title: "Settings & Configurations", slug: "settings"},
    {
        type: "collapsible",
        id: "settings",
        icon: <Settings size={16} />,
        title: "Settings",
        slug: "settings",
        showAlert: true,
        children: [
            // {
            //     type: "collapsible",
            //     id: "general-settings",
            //     title: "General Settings",
            //     slug: "general-settings",
            //     icon: <Settings2 size={16} />,
            //     children: [
            //         {
            //             type: "link",
            //             to: "/admin/settings/profile",
            //             title: "Account",
            //             slug: "general-settings",
            //         },
            //     ],
            // },
            // {
            //     type: "collapsible",
            //     id: "website-settings",
            //     title: "Website Settings",
            //     slug: "website-settings",
            //     icon: <GlobeIcon size={16} />,
            //     children: [
            //         {
            //             type: "link",
            //             to: "/admin/settings/company-settings",
            //             title: "Company Settings",
            //             slug: "website-settings",
            //         },
            //         {
            //             type: "link",
            //             to: "/admin/settings/localization",
            //             title: "Localization Settings",
            //             slug: "website-settings",
            //         },
            //     ],
            // },
            {
                type: "collapsible",
                id: "system-settings",
                title: "System Settings",
                slug: "system-settings",
                icon: <Cpu size={16} />,
                children: [
                    {
                        type: "link",
                        to: "/admin/settings/email-settings",
                        title: "Email Settings",
                        slug: "system-settings",
                    },
                    // {
                    //     type: "link",
                    //     to: "/admin/settings/email-templates",
                    //     title: "Email Templates",
                    //     slug: "system-settings",
                    // },
                    // {
                    //     type: "link",
                    //     to: "/admin/settings/signatures",
                    //     title: "Signatures",
                    //     slug: "system-settings",
                    // },
                ],
            },

            {
                type: "collapsible",
                id: "finance-settings",
                title: "Finance Settings",
                slug: "finance-settings",
                icon: <CircleDollarSignIcon size={16} />,
                showAlert: true,
                children: [
                    {
                        type: "link",
                        to: "/admin/settings/bank-accounts",
                        title: "Bank Accounts",
                        slug: "finance-settings",
                    },
                    {
                        type: "link",
                        to: "/admin/settings/tax-rates",
                        title: "Tax Rates",
                        slug: "finance-settings",
                    },
                    {
                        type: "link",
                        to: "/admin/settings/tax-groups",
                        title: "Tax Groups",
                        slug: "finance-settings",
                    },
                    {
                        type: "link",
                        to: "/admin/settings/currencies",
                        title: "Currencies",
                        slug: "finance-settings",
                        showAlert: true,
                    },
                ],
            },

            {
                type: "collapsible",
                id: "module-settings",
                title: "Module Settings",
                slug: "module-settings",
                icon: <Settings size={16} />,
                children: [
                    {
                        type: "link",
                        to: "/admin/settings/module-settings/expense",
                        title: "Expense",
                        slug: "module-settings",
                    },
                    // {
                    //     type: "link",
                    //     to: "/admin/settings/module-settings/quotations",
                    //     title: "Quotations",
                    //     slug: "module-settings",
                    // }
                ],
            },

            {
                type: "collapsible",
                id: "master-settings",
                title: "Master Settings",
                slug: "master-settings",
                icon: <Layers3Icon size={16} />,
                children: [
                    {
                        type: "link",
                        to: "/admin/settings/master-settings/sample-masters",
                        title: "Sample Masters",
                        slug: "master-settings",
                    },
                    {
                        type: "link",
                        to: "/admin/settings/master-settings/page-formats",
                        title: "PDF Format",
                        slug: "master-settings",
                    }
                ],
            },
        ],
    },
    // {
    //     type: "link",
    //     to: "/admin/settings/reminders",
    //     icon: <ClockFading size={16} />,
    //     title: "Reminders",
    //     slug: "system-settings",
    // },
];

// --- Helper Functions for Link Styling ---
const getLinkClasses = ({isActive}: {isActive: boolean}) =>
    `flex items-center p-2 my-1 text-sm font-medium rounded-lg transition-colors duration-200 relative ${isActive
        ? "bg-purple-100 text-purple-600 border-l-4 border-purple-600"
        : "text-gray-600 hover:bg-gray-100 border-l-4 border-transparent"
    }`;

const getSubLinkClasses = ({isActive}: {isActive: boolean}) =>
    `block py-2 px-2 text-sm font-medium rounded-md transition-colors duration-200 relative ${isActive
        ? "bg-purple-100 text-purple-600 border-l-4 border-purple-600"
        : "text-gray-600 hover:bg-gray-100 border-l-4 border-transparent"
    }`;

// --- Permission Check Helpers ---
const canView = (
    slug: string,
    permissions: PermissionSet[],
    user: any
): boolean => {
    if (user && user.user_type === 1) return true; // Super admin can view all
    const perm = permissions.find((p) => p.moduleSlug === slug);
    if (!perm) return false;
    return perm.allowAll || perm.view;
};

const canCreate = (
    slug: string,
    permissions: PermissionSet[],
    user: any
): boolean => {
    if (user && user.user_type === 1) return true; // Super admin can create all
    const perm = permissions.find((p) => p.moduleSlug === slug);
    if (!perm) return false;
    return perm.allowAll || perm.create;
};

// --- NavItem Component (for top-level links) ---
const NavItem = ({
    item,
    isSidebarOpen,
    permissions,
    user,
    getAlert,
    isCurrencyUpToDate,
}: {
    item: NavLinkItem;
    isSidebarOpen: boolean;
    permissions: PermissionSet[];
    user: any;
    getAlert: (slug: string) => boolean;
    isCurrencyUpToDate: boolean;
}) => {
    const {pathname} = useLocation();
    const {to, icon, title, slug, addPath} = item;
    const isActive = to === "/admin" ? pathname === to : pathname.startsWith(to);

    return (
        <div className="relative group">
            <NavLink to={to} className={getLinkClasses({isActive})}>
                <div className="flex items-center">
                    {icon}
                    <span
                        className={`flex items-center gap-2 ml-2 transition-opacity font-medium duration-300 whitespace-nowrap ${isSidebarOpen ? "opacity-100" : "opacity-0 pointer-events-none"
                            }`}
                    >
                        {title}

                        {item.showAlert && shouldShowBanner() && (
                            <span className="h-2 w-2 bg-red-500 rounded-full"></span>
                        )}

                        {getAlert(slug) && (
                            <span className="h-2 w-2 bg-red-500 rounded-full"></span>
                        )}
                    </span>
                </div>
            </NavLink>
            {isSidebarOpen && addPath && canCreate(slug, permissions, user) && isCurrencyUpToDate && (
                <Link
                    to={addPath}
                    className="absolute right-0 top-0 h-full w-8 flex items-center justify-center bg-purple-600 text-white rounded-r-lg opacity-0 group-hover:opacity-100 transition-opacity"
                >
                    <Plus size={18} />
                </Link>
            )}
        </div>
    );
};

const SubNavLinkItem = ({
    item,
    permissions,
    user,
    getAlert,
    isCurrencyUpToDate,
}: {
    item: NavLinkItem;
    permissions: PermissionSet[];
    user: any;
    getAlert: (slug: string) => boolean;
    isCurrencyUpToDate: boolean;
}) => {
    const {to, title, slug, addPath} = item;

    return (
        <div className="relative group/subitem">
            <NavLink to={to} className={getSubLinkClasses}>
                <span className="flex items-center gap-2">
                    {title}

                    {item.showAlert && shouldShowBanner() && (
                        <span className="h-2 w-2 bg-red-500 rounded-full"></span>
                    )}

                    {getAlert(slug) && (
                        <span className="h-2 w-2 bg-red-500 rounded-full"></span>
                    )}
                </span>
            </NavLink>

            {addPath && canCreate(slug, permissions, user) && isCurrencyUpToDate && (
                <Link
                    to={addPath}
                    className="absolute right-0 top-0 h-full w-8 flex items-center justify-center bg-purple-600 text-white rounded-r-lg opacity-0 group-hover/subitem:opacity-100 transition-opacity"
                >
                    <Plus size={18} />
                </Link>
            )}
        </div>
    );
};

// --- CollapsibleNavItem Component ---
interface CollapsibleNavItemProps {
    item: NavCollapsibleItem;
    isSidebarOpen: boolean;
    openMenus: Record<string, boolean>;
    activePath: string[];
    onToggle: (id: string) => void;
    level: number;
    permissions: PermissionSet[];
    user: any;
    getAlert: (slug: string) => boolean;
    isCurrencyUpToDate: boolean;
}

// This is the updated CollapsibleNavItem component
const CollapsibleNavItem = ({
    item,
    isSidebarOpen,
    openMenus,
    activePath,
    onToggle,
    level,
    permissions,
    user,
    getAlert,
    isCurrencyUpToDate,
}: CollapsibleNavItemProps) => {
    const {id, icon, title, children, slug, addPath} = item;
    const isOpen = openMenus[id] || false;
    const isChildActive = activePath.includes(id);

    const paddingClass = "p-2 my-1";
    const activeClass =
        isChildActive && isSidebarOpen
            ? "bg-gray-100 text-gray-800"
            : "text-gray-600 hover:bg-gray-100";

    return (
        <div className="relative group">
            <button
                onClick={() => onToggle(id)}
                className={`ml-1 flex items-center justify-between w-full text-sm font-medium rounded-lg transition-colors duration-300 text-left ${paddingClass} ${activeClass}`}
            >
                <div className="flex items-center">
                    {icon}
                    <span
                        className={`flex items-center gap-2 ml-2 transition-opacity duration-300 whitespace-nowrap font-medium ${isSidebarOpen ? "opacity-100" : "opacity-0 pointer-events-none"
                            }`}
                    >
                        {title}

                        {item.showAlert && shouldShowBanner() && (
                            <span className="h-2 w-2 bg-red-500 rounded-full"></span>
                        )}

                        {getAlert(slug) && (
                            <span className="h-2 w-2 bg-red-500 rounded-full"></span>
                        )}
                    </span>
                </div>
                {isSidebarOpen && (
                    <ChevronDown
                        size={16}
                        className={`transition-transform duration-300 ${isOpen ? "rotate-180" : ""
                            }`}
                    />
                )}
            </button>

            {isSidebarOpen && addPath && canCreate(slug, permissions, user) && (
                <Link
                    to={addPath}
                    className="absolute right-0 top-0 h-full w-8 flex items-center justify-center bg-purple-600 text-white rounded-r-lg opacity-0 group-hover:opacity-100 transition-opacity"
                >
                    <Plus size={18} />
                </Link>
            )}

            <div
                className={`overflow-hidden transition-all duration-300 ease-in-out ${isOpen && isSidebarOpen ? "max-h-screen" : "max-h-0"
                    }`}
            >
                <div
                    className="space-y-1"
                    style={{
                        paddingLeft: level <= 1 ? level * 1.5 + "rem" : level - 0.5 + "rem",
                    }}
                >
                    {children.map((subItem) => {
                        switch (subItem.type) {
                            case "link":
                                return (
                                    <SubNavLinkItem
                                        key={subItem.to}
                                        item={subItem}
                                        permissions={permissions}
                                        user={user}
                                        getAlert={getAlert}
                                        isCurrencyUpToDate={isCurrencyUpToDate}
                                    />
                                );
                            case "collapsible":
                                return (
                                    <CollapsibleNavItem
                                        key={subItem.id}
                                        item={subItem}
                                        isSidebarOpen={isSidebarOpen}
                                        openMenus={openMenus}
                                        activePath={activePath}
                                        onToggle={onToggle}
                                        level={level + 1}
                                        permissions={permissions}
                                        user={user}
                                        getAlert={getAlert}
                                        isCurrencyUpToDate={isCurrencyUpToDate}
                                    />
                                );
                            default:
                                return null;
                        }
                    })}
                </div>
            </div>
        </div>
    );
};

// --- Helper to find the full path of the active menu ---
const findActiveMenuPath = (
    items: NavItemType[],
    pathname: string
): string[] => {
    for (const item of items) {
        if (item.type === "collapsible") {
            if (
                item.children.some(
                    (child) => child.type === "link" && pathname.startsWith(child.to)
                )
            ) {
                return [item.id];
            }
            const pathInChild = findActiveMenuPath(item.children, pathname);
            if (pathInChild.length > 0) {
                return [item.id, ...pathInChild];
            }
        }
    }
    return [];
};

const findPathToId = (items: NavItemType[], targetId: string): string[] => {
    for (const item of items) {
        if (item.type === "collapsible") {
            // Check if the current item is the one we're looking for
            if (item.id === targetId) {
                return [item.id];
            }
            // If not, search in its children
            const pathInChild = findPathToId(item.children, targetId);
            // If found in a child, prepend the current item's ID to the path
            if (pathInChild.length > 0) {
                return [item.id, ...pathInChild];
            }
        }
    }
    // Return an empty array if not found
    return [];
};

// --- Main Sidebar Component ---
const Sidebar = ({isOpen}: {isOpen: boolean}) => {
    const {pathname} = useLocation();
    const navigate = useNavigate();

    const {user} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector(
        (state: RootState) => state.systemSettings
    );

    const {data: pendingCounts} = useSelector(
        (state: RootState) => state.pending
    );

    const getAlert = (slug: string) => {
        if (slug === "mrin") return (pendingCounts.mrinApprovalPending > 0 || pendingCounts.mrinProductionPending > 0)
        if (slug === "mrin-approval") return pendingCounts.mrinApprovalPending > 0;
        if (slug === "mrin-production") return pendingCounts.mrinProductionPending > 0;

        if (slug === "route-card") return pendingCounts.routeCardPending > 0;
        if (slug === "testing-flow") return pendingCounts.routeCardPending > 0;

        if (slug === "store") return pendingCounts.storePending > 0;

        if (slug === "pgrn") return pendingCounts.pgrnPending > 0;
        if (slug === "pgrn-pending") return pendingCounts.pgrnPending > 0;

        if (slug === "purchases") {
            return (
                pendingCounts.grnPending > 0 ||
                pendingCounts.orderConvertPending > 0 ||
                pendingCounts.purchaseOrderPending > 0 ||
                pendingCounts.iirPending > 0 ||
                pendingCounts.iirApprovalPending > 0

            );
        }
        if (slug === "grn-pendings") return pendingCounts.grnPending > 0;
        if (slug === "purchase-orders") return pendingCounts.orderConvertPending > 0;
        if (slug === "purchases-pendings") return pendingCounts.purchaseOrderPending > 0;
        if (slug === "iir") return pendingCounts.iirPending > 0;
        if (slug === "iir-approve") return pendingCounts.iirApprovalPending > 0;

        if (slug === "customer-payments") return pendingCounts.customerPaymentPending > 0;
        if (slug === "supplier-payments") return pendingCounts.supplierPaymentPending > 0;

        if (slug === "tools-machines") return pendingCounts.acceptToolsPending > 0;
        if (slug === "accept-tools") return pendingCounts.acceptToolsPending > 0;
        return false;
    };

    const [isCurrencyUpToDate, setIsCurrencyUpToDate] = useState(true);

    // console.log('Permissions array:', systemSettings?.permissions);
    const permissions = systemSettings?.permissions || [];
    // console.log('Available permissions:', permissions.map(p => p.moduleSlug));

    const activePath = useMemo(
        () => findActiveMenuPath(navItems, pathname),
        [pathname]
    );
    const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({});

    useEffect(() => {
        const newOpenState: Record<string, boolean> = {};
        activePath.forEach((id) => {
            newOpenState[id] = true;
        });
        setOpenMenus(newOpenState);
    }, [activePath]);

    useEffect(() => {
        const fetchCurrencyStatus = async () => {
            try {
                const response = await axios.get(Constants.GET_CURRENCY_UPDATE_STATUS_URL);

                setIsCurrencyUpToDate(
                    response.data.data.isCurrencyUpToDate
                );
            } catch (error) {
                console.error(error);
            }
        };
        fetchCurrencyStatus();
    }, []);

    const handleToggle = (id: string) => {
        setOpenMenus((prev) => {
            const isCurrentlyOpen = !!prev[id];

            // If the user is trying to CLOSE an already open menu...
            if (isCurrentlyOpen) {
                // Find the path to the item being closed.
                const path = findPathToId(navItems, id);
                // The new state will be its parent's path.
                const parentPath = path.slice(0, -1);
                const newOpenState: Record<string, boolean> = {};
                parentPath.forEach((pathId) => {
                    newOpenState[pathId] = true;
                });
                return newOpenState;
            }
            // If the user is trying to OPEN a menu...
            else {
                // Find the full path to the item.
                const pathToOpen = findPathToId(navItems, id);
                // The new state will be this exact path, closing all other menus.
                const newOpenState: Record<string, boolean> = {};
                pathToOpen.forEach((pathId) => {
                    newOpenState[pathId] = true;
                });
                return newOpenState;
            }
        });
    };

    const filterNavItems = useMemo(() => {
        function filter(items: NavItemType[]): NavItemType[] {
            return items
                .map((item) => {
                    if (item.type === "header") {
                        return item;
                    }

                    if (!canView(item.slug, permissions, user)) {
                        return null;
                    }

                    if (item.type === "collapsible") {
                        const visibleChildren = filter(item.children);
                        if (visibleChildren.length > 0) {
                            return {...item, children: visibleChildren};
                        }
                        return null;
                    }
                    return item;
                })
                .filter(Boolean) as NavItemType[];
        }
        return filter(navItems);
    }, [permissions, user]);

    return (
        <aside
            className={`bg-gray-50 text-gray-950 flex flex-col transition-all duration-300 ease-in-out z-0 border-r border-gray-200 ${isOpen ? "w-60" : "w-20"
                }`}
        >
            <div className="p-4 flex items-center h-auto">
                {systemSettings?.company?.favicon && (
                    <img
                        src={systemSettings?.company?.favicon}
                        alt="Logo"
                        className={`h-6 w-6 ${isOpen ? "hidden" : ""}`}
                    />
                )}
                <span
                    onClick={() => navigate("/admin/dashboard")}
                    className={`text-xl font-medium ml-2 text-gray-950 transition-opacity duration-200 whitespace-nowrap cursor-pointer ${isOpen ? "opacity-100" : "opacity-0"
                        }`}
                >
                    {systemSettings?.company?.siteLogo && (
                        <img
                            src={systemSettings?.company?.siteLogo}
                            alt="Logo"
                            className="w-50"
                        />
                    )}
                </span>
            </div>
            <nav className="flex-1 px-3 py-2 overflow-y-auto">
                {filterNavItems.map((item, index) => {
                    switch (item.type) {
                        case "header":
                            return (
                                <p
                                    key={index}
                                    className={`${index > 0 ? "mt-4 pt-2" : ""
                                        } mb-1 text-xs font-medium text-gray-400 uppercase ${index > 0 ? "border-t border-gray-200" : ""
                                        } tracking-wider transition-opacity duration-300 ease-in-out ${isOpen ? "opacity-100" : "hidden"
                                        }`}
                                >
                                    {item.title}
                                </p>
                            );
                        case "link":
                            return (
                                <NavItem
                                    key={item.to}
                                    item={item}
                                    isSidebarOpen={isOpen}
                                    permissions={permissions}
                                    user={user}
                                    getAlert={getAlert}
                                    isCurrencyUpToDate={isCurrencyUpToDate}
                                />
                            );
                        case "collapsible":
                            return (
                                <CollapsibleNavItem
                                    key={item.id}
                                    item={item}
                                    isSidebarOpen={isOpen}
                                    openMenus={openMenus}
                                    activePath={activePath}
                                    onToggle={handleToggle}
                                    level={1}
                                    permissions={permissions}
                                    user={user}
                                    getAlert={getAlert}
                                    isCurrencyUpToDate={isCurrencyUpToDate}
                                />
                            );
                        default:
                            return null;
                    }
                })}
            </nav>
            {isOpen && <BottomBar />}
        </aside>
    );
};

export default Sidebar;
