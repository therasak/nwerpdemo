import {Route, Routes} from "react-router-dom";
import AdminLogin from "@pages/admin/auth/AdminLogin";
import AdminDashboard from "@pages/admin/AdminDashboard";
import ProtectedRoute from "./ProtectedRoute";
import AdminLayout from "@components/admin/layouts/AdminLayout";
import UnitList from "@pages/admin/productAndServices/UnitList";
import BrandList from "@pages/admin/productAndServices/BrandList";
import CategoryList from "@pages/admin/productAndServices/Categories";
import ProductList from "@pages/admin/productAndServices/ProductList";
import AddProduct from "@pages/admin/productAndServices/AddProduct";
import EditProduct from "@pages/admin/productAndServices/EditProduct";
import TaxRateList from "@pages/admin/settings/TaxRates";
import TaxGroups from "@pages/admin/settings/TaxGroups";
import AccountSettings from "@pages/admin/settings/AccountSettings";
import SupplierList from "@pages/admin/purchases/SupplierList";
import SignatureList from "@pages/admin/settings/systemSettings/SignatureList";
import PurchaseOrderList from "@pages/admin/purchases/PurchaseOrderList";
import CreatePurchaseOrder from "@pages/admin/purchases/CreatePurchaseOrder";
import BankAccountList from "@pages/admin/settings/financeSettings/BankAccountList";
import CompanySettings from "@pages/admin/settings/websiteSettings/CompanySettings";
import EditPurchaseOrder from "@pages/admin/purchases/EditPurchaseOrder";
import PurchaseList from "@pages/admin/purchases/PurchaseList";
// import CreatePurchase from "@pages/admin/purchases/CreatePurchase";
import SupplierPayments from "@pages/admin/purchases/SupplierPayments";
import DebitNoteList from "@pages/admin/purchases/DebitNoteList";
import CreateDebitNote from "@pages/admin/purchases/CreateDebitNote";
import CurrencyList from "@pages/admin/settings/financeSettings/currencies/CurrencyList";
import LocalizationSettings from "@pages/admin/settings/websiteSettings/LocalizationSettings";
import CustomerList from "@pages/admin/customers/CustomerList";
import CustomerForm from "@pages/admin/customers/CreateCustomer";
import EditCustomer from "@pages/admin/customers/EditCustomer";
import QuotationList from "@pages/admin/quotations/QuotationList";
import CreateNewQuotation from "@pages/admin/quotations/CreateNewQuotation";
import EditQuotation from "@pages/admin/quotations/EditQuotation";
import AdminLogout from "@pages/admin/auth/AdminLogout";
import InvoiceTemplateList from "@pages/admin/invoices/InvoiceTemplateList";
import CreateInvoice from "@pages/admin/invoices/CreateInvoice";
import InvoiceList from "@pages/admin/invoices/InvoiceList";
import EditInvoice from "@pages/admin/invoices/EditInvoice";
import ViewInvoice from "@pages/admin/invoices/ViewInvoice";
import ViewEwayBill from "@pages/admin/invoices/ViewEwayBill";
import CreditNoteList from "@pages/admin/credit-notes/CreditNoteList";
import AddCreditNote from "@pages/admin/credit-notes/AddCreditNote";
import EditCreditNote from "@pages/admin/credit-notes/EditCreditNote";
import InventoryList from "@pages/admin/inventory/InventoryList";
import EmailSettings from "@pages/admin/settings/systemSettings/EmailSettings";
import DeliveryChallanList from "@pages/admin/delivery-challan/DeliveryChallanList";
import NewDeliveryChallan from "@pages/admin/delivery-challan/NewDeliveryChallan";
import RolesList from "@pages/admin/roles-permissions/RolesList";
import EditDeliveryChallan from "@pages/admin/delivery-challan/EditDeliveryChallan";
import ViewDeliveryChallan from "@pages/admin/delivery-challan/ViewDeliveryChallan";
import UserList from "@pages/admin/users/UserList";
import RolePermissions from "@pages/admin/roles-permissions/RolePermissions";
import Unauthorized from "@pages/admin/errors/Unauthorized";
import PurchaseReport from "@pages/admin/reports/transaction-reports/PurchaseReport";
import PurchaseOrderReport from "@pages/admin/reports/transaction-reports/PurchaseOrderReport";
import EmailTemplateList from "@pages/admin/settings/systemSettings/EmailTemplateList";
import PurchaseReturnReport from "@pages/admin/reports/transaction-reports/PurchaseReturnReport";
import QuotationReport from "@pages/admin/reports/transaction-reports/QuotationReport";
import SalesReport from "@pages/admin/reports/transaction-reports/SalesReport";
import SalesReturnReport from "@pages/admin/reports/transaction-reports/SalesReturnReport";
import IncomeReport from "@pages/admin/reports/accounting-reports/IncomeReport";
import ProfileSettings from "@pages/admin/settings/ProfileSettings";
import ExpenseReport from "@pages/admin/reports/accounting-reports/ExpenseReport";
import InventoryReport from "@pages/admin/reports/inventory-reports/InventoryReport";
import LowStockReport from "@pages/admin/reports/inventory-reports/LowStockReport";
import OutOfStockReport from "@pages/admin/reports/inventory-reports/OutOfStockReport";
import ExpenseList from "@pages/admin/finance-and-accounting/ExpenseList";
import Seo from "@components/admin/Seo";
import OverviewPurchase from "@pages/admin/purchases/OverviewPurchase";
import EmailInvoice from "@pages/admin/invoices/EmailInvoice";
import EditPurchase from "@pages/admin/purchases/EditPurchase";
import ExpenseCategoryList from "@pages/admin/finance-and-accounting/ExpenseCategoryList";
import PettyCashList from "@pages/admin/finance-and-accounting/PettyCashList";
import BankTransactionList from "@pages/admin/finance-and-accounting/BankTransactionList";
import Banking from "@pages/admin/finance-and-accounting/Banking";
import ReconcilationList from "@pages/admin/finance-and-accounting/ReconcilationList";
import CoustomFields from "@pages/admin/settings/systemSettings/CoustomFields";
import Reminder from "@pages/admin/settings/systemSettings/Reminder";
import QuotationSettings from "@pages/admin/settings/moduleSettings/quotation/QuotationSettings";
import EmailQuotation from "@pages/admin/quotations/EmailQuotation";
import ViewQuotation from "@pages/admin/quotations/ViewQuotation";
import ExpenseSettings from "@pages/admin/settings/moduleSettings/expense/ExpenseSettings";
// import UnderConstruction from "@pages/admin/under-construction/UnderConstruction"
// import UnderConstruction from "@pages/admin/under-construction/UnderConstruction";
import Bom from "@pages/admin/bom/Bom";
import BomEdit from "@pages/admin/bom/BomEdit";
import ViewBomModal from "@pages/admin/bom/ViewBOM";
// import WorkOders from "@pages/admin/work-orders/WorkOrders";
import WorkFlowChart from "@pages/admin/work-flow-chart/WorkFlowChart";
import WorkFlowChartEdit from "@pages/admin/work-flow-chart/WorkFlowChartEdit";
import PurchasePendingList from "@pages/admin/purchases/PurchasePendingList";
import OverviewDebit from "@pages/admin/purchases/OverviewDebit";
import QualityTestingList from "@pages/admin/purchases/QualityTestingList";
import TestQuality from "@pages/admin/purchases/TestQuality";
import GrnList from "@pages/admin/purchases/GrnList";
import CreateGrn from "@pages/admin/purchases/CreateGrn";
import SalesOrder from "@pages/admin/sale-order/SaleOrder";
import SaleOrderCreate from "@pages/admin/sale-order/SaleOrderCreate";
import OverviewGrn from "@pages/admin/purchases/OverviewGrn";
import IirList from "@pages/admin/purchases/IirList";
import EditIir from "@pages/admin/purchases/EditIir";
import OverviewIir from "@pages/admin/purchases/OverviewIir";
import Instruments from "@pages/admin/productAndServices/Instruments";
import MRINList from "@pages/admin/MRIN/MRINList";
import MRINEdit from "@pages/admin/MRIN/MRINEdit";
import MRINView from "@pages/admin/MRIN/MRINView";
import EditSaleOrder from "@pages/admin/sale-order/EditSaleOrder";
import ViewSaleOrder from "@pages/admin/sale-order/ViewSaleOrder";
import EmailSaleOrder from "@pages/admin/sale-order/EmailSaleOrder";
import SaleOrderReceipt from "@pages/admin/sale-order/SaleOrderReceipt";
import EmailPurchase from "@pages/admin/purchases/EmailPurchase";
import PurchaseReceipt from "@pages/admin/purchases/PurchaseReceipt";
import MRINProductionList from "@pages/admin/MRIN/MRINProductionList";
import MRINApprovalList from "@pages/admin/MRIN/MRINApprovalList";
import MRINApprovalView from "@pages/admin/MRIN/MRINApprovalView";
import MRINProductionView from "@pages/admin/MRIN/MRINProductionView";
import GrnPendings from "@pages/admin/purchases/GrnPendings";
import SampleMasters from "@pages/admin/settings/masterSettings/SampleMasters";
import RouteCardList from "@pages/admin/route-card/RouteCardList";
import EditRoutCard from '@pages/admin/route-card/EditRouteCard'
import RouteCardTestList from "@pages/admin/route-card/RouteCardTestList";
import EditRouteCardTest from "@pages/admin/route-card/EditRouteCardTest";
import FinalGoodsList from "@pages/admin/final-good/FinalGoodsList";
import ExcessIssueList from "@pages/admin/excess-issue/ExcessIssueList";
import CreateExcessIssue from "@pages/admin/excess-issue/CreateExcessIssue";
import EditExcessIssue from "@pages/admin/excess-issue/EditExcessIssue";
import ShowStoreEIN from "@pages/admin/excess-issue/ShowStoreEIN";
import EditStoreEIN from "@pages/admin/excess-issue/EditStoreEIN";
import ViewExcessIssue from "@pages/admin/excess-issue/ViewExcessIssue";
import PageFormats from "@pages/admin/settings/masterSettings/PageFormats";
import PgrnList from "@pages/admin/pgrn/PgrnList";
import PgrnPending from "@pages/admin/pgrn/PgrnPending";
import PgrnCreate from "@pages/admin/pgrn/PgrnCreate";
import PgrnEdit from "@pages/admin/pgrn/pgrnEdit";
import PgrnAccept from "@pages/admin/pgrn/PgrnAccept";
import PgrnView from "@pages/admin/pgrn/PgrnView";
import TrashList from "@pages/admin/trash/TrashList";
import Tools from "@pages/admin/tools-machines/Tools";
import Assets from "@pages/admin/tools-machines/Assets";
import Machines from "@pages/admin/tools-machines/Machines";
import AcceptToolsRequests from "@pages/admin/tools-machines/AcceptToolsRequests";
import AcceptToolForm from "@pages/admin/tools-machines/Accepttoolform";
import IssueTools from "@pages/admin/tools-machines/IssueTools";
import CustomerPayments from "@pages/admin/invoices/CustomerPayments";
import DisplayProducts from "@pages/admin/productAndServices/DisplayProducts";
import EditGrn from "@pages/admin/purchases/EditGrn";
import BomReviewList from "@pages/admin/bom/BomReviewList";
import BomApproveList from "@pages/admin/bom/BomApproveList";
import BomReviewEdit from "@pages/admin/bom/BomReviewEdit";
import BomApproveEdit from "@pages/admin/bom/BomApproveEdit";
import MRINIssueList from "@pages/admin/MRIN/MRINIssueList";
import ScrapList from "@pages/admin/excess-issue/ScrapList";
import MRINIssueEdit from "@pages/admin/MRIN/MRINIssueEdit";
import ApproveIirList from "@pages/admin/purchases/ApproveIirList";
import ApproveIir from "@pages/admin/purchases/ApproveIir";
import AssetsList from "@pages/admin/finance-and-accounting/AssetsList";
import AssetForm from "@pages/admin/finance-and-accounting/AssetForm";
import CustomerVoucher from "@pages/admin/finance-and-accounting/CustomerVoucher";
import SupplierVoucher from "@pages/admin/finance-and-accounting/SupplierVoucher";
import PgrnReviewList from "@pages/admin/pgrn/PgrnReviewList";
import PgrnReviewEdit from "@pages/admin/pgrn/PgrnReviewEdit";
import PgrnReviewView from "@pages/admin/pgrn/PgrnReviewView";
import MRINReceivedList from "@pages/admin/MRIN/MRINReceivedList";
import MRINReceivedView from "@pages/admin/MRIN/MRINReceivedView";
import BomReviewPage from "@pages/admin/bom/BomReviewPage";
import BomApprovePage from "@pages/admin/bom/BomApprovePage";
import SpareList from "@pages/admin/critical-spare/SpareList";
import SpareCreate from "@pages/admin/critical-spare/SpareCreate";
import SpareEdit from "@pages/admin/critical-spare/SpareEdit";
import SpareRequest from "@pages/admin/critical-spare/SpareRequest";
import SpareRequestForm from "@pages/admin/critical-spare/SpareRequestForm";
import AccpetRequestList from "@pages/admin/critical-spare/AccpetRequestList";
import SpareRequestView from "@pages/admin/critical-spare/SpareRequestView";
import PurchaseSpareList from "@pages/admin/critical-spare/PurchaseSpareList";
import CreateSparePurchase from "@pages/admin/critical-spare/CreatesparePurchase";
import ViewSparePurchase from "@pages/admin/critical-spare/ViewSparePurchase";
import GrnSpareList from "@pages/admin/critical-spare/GrnSpareList";
import CreateSpareGrn from "@pages/admin/critical-spare/CreateSpareGrn";
import ViewSpareGrn from "@pages/admin/critical-spare/ViewSpareGrn";
import StockList from "@pages/admin/critical-spare/StockList"
import IssueSpare from "@pages/admin/critical-spare/IssueSpare";
import GrnApprovalList from "@pages/admin/purchases/GrnApprovalList";
import GrnApprovalView from "@pages/admin/purchases/GrnApprovalView";

const AdminRoute = () => {
    return (
        <Routes>
            <Route path="/login" element={<><Seo title="Login" /><AdminLogin /></>} />

            <Route element={<AdminLayout />}>
                {/* Dashboard */}
                <Route element={<ProtectedRoute moduleSlug="dashboard" action="view" />}>
                    <Route
                        index
                        element={<><Seo title="Dashboard" /><AdminDashboard /></>}
                    />
                </Route>

                <Route element={<ProtectedRoute moduleSlug="dashboard" action="view" />}>
                    <Route path="/dashboard" element={<><Seo title="Dashboard" /><AdminDashboard /></>} />
                </Route>

                {/* Product & Services */}
                <Route element={<ProtectedRoute moduleSlug="product-services" action="view" />}>
                    <Route path="/units" element={<><Seo title="Units" /><UnitList /></>} />
                    <Route path="/brands" element={<><Seo title="Brands" /><BrandList /></>} />
                    <Route path="/categories" element={<><Seo title="Categories" /><CategoryList /></>} />
                    <Route path="/products" element={<><Seo title="Products" /><ProductList /></>} />
                    <Route path="/products/new" element={<><Seo title="New Product" /><AddProduct /></>} />
                    <Route path="/products/edit/:id" element={<><Seo title="Edit Product" /><EditProduct /></>} />

                    {/* <Route path="/products/edit/:id" element={<><Seo title="Edit Product" /><EditProduct /></>} /> */}
                </Route>

                {/* Inventory */}
                <Route element={<ProtectedRoute moduleSlug="inventory" action="view" />}>
                    <Route path="/inventory" element={<><Seo title="Inventory" /><InventoryList /></>} />
                </Route>


                {/* Final Gooda */}
                <Route element={<ProtectedRoute moduleSlug="fg-stock" action="view" />}>
                    <Route path="/final-goods" element={<><Seo title="Final Goods" /><FinalGoodsList /></>} />
                </Route>


                {/* Billing of Material */}
                <Route element={<ProtectedRoute moduleSlug="bom" action="view" />}>
                    <Route path="/bom" element={<><Seo title="Bill Of Material" /><Bom /></>} />
                    <Route path="/bom/edit/:id" element={<><Seo title="BOM Editt" /><BomEdit /></>} />
                    <Route path="/bom/view" element={<><Seo title="Bill Of Material" /><ViewBomModal /></>} />
                    <Route path="/bom-review" element={<><Seo title="Bill Of Material Review" /><BomReviewList /></>} />
                    <Route path="/bom-review/review" element={<><Seo title="Bill Of Material Review" /><BomReviewPage /></>} />
                    <Route path="/bom-review/edit/:id" element={<><Seo title="BOM Review Edit" /><BomReviewEdit /></>} />
                    <Route path="/bom-approve" element={<><Seo title="Bill Of Material Approve" /><BomApproveList /></>} />
                    <Route path="/bom-approve/approve" element={<><Seo title="Bill Of Material Approve" /><BomApprovePage /></>} />
                    <Route path="/bom-approve/edit/:id" element={<><Seo title="BOM Approve Edit" /><BomApproveEdit /></>} />
                </Route>

                {/* Work Flow Chart */}
                <Route element={<ProtectedRoute moduleSlug="work-flow-chart" action="view" />}>
                    <Route path="/work-flow-chart" element={<><Seo title="Work Flow Chart" /><WorkFlowChart /></>} />
                    <Route path="/work-flow-chart/edit/:id" element={<><Seo title="Work Flow Chart" /><WorkFlowChartEdit /></>} />
                </Route>


                {/* Critical Spare */}
                <Route element={<ProtectedRoute moduleSlug="spare-list" action="view" />}>
                    <Route path="/critical-spare-list" element={<><Seo title="Critical Spare List" /><SpareList /></>} />
                    <Route path="/critical-spare/create" element={<><Seo title="Critical Spare create" /><SpareCreate /></>} />
                    <Route path="/critical-spare/edit/:id" element={<><Seo title="Critical Spare edit" /><SpareEdit /></>} />
                </Route>

                <Route element={<ProtectedRoute moduleSlug="spare-request" action="view" />}>
                    <Route path="/spare-request" element={<><Seo title="Critical Spare Request" /><SpareRequest /></>} />
                    <Route path="/spare-requestForm" element={<><Seo title="Critical Spare Request From" /><SpareRequestForm /></>} />
                    <Route path="/spare-requestForm/:id" element={<><Seo title="Edit Critical Spare Request" /><SpareRequestForm /></>} />
                </Route>

                <Route element={<ProtectedRoute moduleSlug="spare-accept-list" action="view" />}>
                    <Route path="/spare-accept-list" element={<><Seo title="Edit Critical Spare Request" /><AccpetRequestList /></>} />
                    <Route path="/spare-accept-list/view/:id" element={<><Seo title="View Spare Request" /><SpareRequestView /></>} />
                </Route>

                <Route element={<ProtectedRoute moduleSlug="spare-purchase-list" action="view" />}>
                    <Route path="/spare-purchase-list" element={<><Seo title="Spare Purchase" /><PurchaseSpareList /></>} />
                    <Route path="/spare-purchase-list/create" element={<><Seo title="Spare Purchase Create" /><CreateSparePurchase /></>} />
                    <Route path="/spare-purchase-create/edit/:id" element={<><Seo title="Spare Purchase Create" /><CreateSparePurchase /></>} />
                    <Route path="/spare-purchase-list/view/:id" element={<><Seo title="Spare Purchase Create" /><ViewSparePurchase /></>} />
                </Route>

                <Route element={<ProtectedRoute moduleSlug="spare-grn-list" action="view" />}>
                    <Route path="/spare-grn-list" element={<><Seo title="Spare Grn" /><GrnSpareList /></>} />
                    <Route path="/spare-grn-list/create/:id" element={<><Seo title="Spare Grn create" /><CreateSpareGrn /></>} />
                    <Route path="/spare-grn-list/edit/:id" element={<><Seo title="Spare Grn create" /><CreateSpareGrn /></>} />
                    <Route path="/spare-grn-list/view/:id" element={<><Seo title="Spare Grn create" /><ViewSpareGrn /></>} />
                </Route>

                <Route element={<ProtectedRoute moduleSlug="spare-stock-list" action="view" />}>
                    <Route path="/spare-stock-list" element={<><Seo title="Spare Stock" /><StockList /></>} />
                </Route>

                <Route element={<ProtectedRoute moduleSlug="spare-issue-list" action="view" />}>
                    <Route path="/spare-issue-list" element={<><Seo title="Spare issue" /><IssueSpare /></>} />
                </Route>

                {/* Invoices */}
                <Route element={<ProtectedRoute moduleSlug="invoices" action="view" />}>
                    <Route path="/invoices" element={<><Seo title="Invoices" /><InvoiceList /></>} />
                    <Route path="/invoices/create-invoice" element={<><Seo title="New Invoice" /><CreateInvoice /></>} />
                    <Route path="/invoices/edit-invoice/:invoiceId" element={<><Seo title="Edit Invoice" /><EditInvoice /></>} />
                    <Route path="/invoices/email/:invoiceId" element={<><Seo title="Email Invoice" /><EmailInvoice /></>} />
                    <Route path="/invoice-templates" element={<><Seo title="Invoice Templates" /><InvoiceTemplateList /></>} />
                </Route>

                {/* PGRN Module */}
                <Route element={<ProtectedRoute moduleSlug="pgrn" action="view" />}>
                    <Route path="/pgrn-list" element={<><Seo title="Pgrn" /><PgrnList /></>} />
                    <Route path="/pgrn-review-list" element={<><Seo title="Pgrn" /><PgrnReviewList /></>} />
                    <Route path="/pgrn-list/new" element={<><Seo title="Pgrn" /><PgrnCreate /></>} />
                    <Route path="/pgrn-list/edit/:id" element={<><Seo title="Pgrn edit" /><PgrnEdit /></>} />
                    <Route path="/pgrn-review-list/edit/:id" element={<><Seo title="Pgrn edit" /><PgrnReviewEdit /></>} />
                    <Route path="/pgrn-list/view/:id" element={<><Seo title="Pgrn edit" /><PgrnView /></>} />
                    <Route path="/pgrn-review-list/view/:id" element={<><Seo title="Pgrn edit" /><PgrnReviewView /></>} />
                    <Route path="/pgrn-pending" element={<><Seo title="Pgrn" /><PgrnPending /></>} />
                    <Route path="/pgrn-pending/accept/:id" element={<><Seo title="Pgrn" /><PgrnAccept /></>} />
                </Route>

                {/* Credit Notes */}
                <Route element={<ProtectedRoute moduleSlug="credit-notes" action="view" />}>
                    <Route path="/credit-notes" element={<><Seo title="Credit Notes" /><CreditNoteList /></>} />
                    <Route path="/credit-notes/new" element={<><Seo title="New Credit Note" /><AddCreditNote /></>} />
                    <Route path="/credit-notes/edit/:id" element={<><Seo title="Edit Credit Note" /><EditCreditNote /></>} />
                </Route>

                {/* Quotations */}
                <Route element={<ProtectedRoute moduleSlug="quotations" action="view" />}>
                    <Route path="/quotations" element={<><Seo title="Quotations" /><QuotationList /></>} />
                    <Route path="/quotations/new" element={<><Seo title="New Quotation" /><CreateNewQuotation /></>} />
                    <Route path="/quotations/edit/:id" element={<><Seo title="Edit Quotation" /><EditQuotation /></>} />
                    <Route path="/quotations/email/:id" element={<><Seo title="Email Quotation" /><EmailQuotation /></>} />
                </Route>

                {/* Sale Order Route */}
                <Route element={<ProtectedRoute moduleSlug="sales-order" action="view" />}>
                    <Route path="/sale-order" element={<><Seo title="Sale Order" /><SalesOrder /></>} />
                    <Route path="/sale-order/new" element={<><Seo title="New Sale Order" /><SaleOrderCreate /></>} />
                    <Route path="/sale-order/edit/:id" element={<><Seo title="Edit Sale Order" /><EditSaleOrder /></>} />
                    <Route path="/sale-order/view/:id" element={<><Seo title="View Sale Order" /><ViewSaleOrder /></>} />
                    <Route path="/sale-order/email/:id" element={<><Seo title="Email Sale Order" /><EmailSaleOrder /></>} />
                </Route>

                {/* MIRN Routes */}
                <Route element={<ProtectedRoute moduleSlug="mrin" action="view" />}>
                    <Route path="/mrin-list" element={<><Seo title="MRIN" /><MRINList /></>} />
                    <Route path="/mrin-list/edit/:id" element={<><Seo title="Edit MRIN" /><MRINEdit /></>} />
                    <Route path="/mrin-issue/edit/:id" element={<><Seo title="Edit MRIN" /><MRINIssueEdit /></>} />
                    <Route path="/mrin-list/view/:id" element={<><Seo title="View MRIN" /><MRINView /></>} />
                    <Route path="/mrin-approval" element={<><Seo title="MRIN Approval List" /><MRINApprovalList /></>} />
                    <Route path="/mrin-approval/view/:id" element={<><Seo title="MRIN Approval View" /><MRINApprovalView /></>} />
                    <Route path="/mrin-production" element={<><Seo title="MRIN Production List" /><MRINProductionList /></>} />
                    <Route path="/mrin-production/view/:id" element={<><Seo title="MRIN Production View" /><MRINProductionView /></>} />
                    <Route path="/mrin-issue" element={<><Seo title="MRIN Issue List" /><MRINIssueList /></>} />
                    <Route path="/mrin-received" element={<><Seo title="MRIN Received List" /><MRINReceivedList /></>} />
                    <Route path="/mrin-received/view/:id" element={<><Seo title="MRIN Received View" /><MRINReceivedView /></>} />

                </Route>

                {/* Route Card Routes */}
                <Route element={<ProtectedRoute moduleSlug="route-card" action="view" />}>
                    <Route path="/route-card" element={<><Seo title="Route Card" /><RouteCardList /></>} />
                    <Route path="/route-card/edit/:id" element={<><Seo title="Route Card" /><EditRoutCard /></>} />
                    <Route path="/route-test" element={<><Seo title="Route Card" /><RouteCardTestList /></>} />
                    <Route path="/route-test/edit/:id" element={<><Seo title="Route Card" /><EditRouteCardTest /></>} />
                </Route>

                {/* EIN Routes */}
                <Route element={<ProtectedRoute moduleSlug="excess-issue" action="view" />}>
                    <Route path="/excess-issues" element={<><Seo title="Excess Issue Note" /><ExcessIssueList /></>} />
                    <Route path="/store" element={<><Seo title="Show Store EIN" /><ShowStoreEIN /></>} />
                    <Route path="/store/edit/:id" element={<><Seo title="Edit Store EIN" /><EditStoreEIN /></>} />
                    <Route path="/excess-issues/new" element={<><Seo title="New Excess Issue Note" /><CreateExcessIssue /></>} />
                    <Route path="/excess-issues/edit/:id" element={<><Seo title="Edit Excess Issue Note" /><EditExcessIssue /></>} />
                    <Route path="/excess-issues/view/:id" element={<><Seo title="View Excess Issue Note" /><ViewExcessIssue /></>} />
                    <Route path="/scrapped" element={<><Seo title="Scrapped List" /><ScrapList /></>} />
                </Route>

                {/* Delivery Challans */}
                <Route element={<ProtectedRoute moduleSlug="delivery-challans" action="view" />}>
                    <Route path="/delivery-challans" element={<><Seo title="Delivery Challans" /><DeliveryChallanList /></>} />
                    <Route path="/delivery-challans/new" element={<><Seo title="New Delivery Challan" /><NewDeliveryChallan /></>} />
                    <Route path="/delivery-challans/edit/:id" element={<><Seo title="Edit Delivery Challan" /><EditDeliveryChallan /></>} />
                    <Route path="/delivery-challans/view/:id" element={<><Seo title="View Delivery Challan" /><ViewDeliveryChallan /></>} />
                </Route>

                {/* Trash Routes */}
                <Route element={<ProtectedRoute moduleSlug="delivery-challans" action="view" />}>
                    <Route path="/trash" element={<><Seo title="trash" /><TrashList /></>} />
                </Route>

                {/* Customers */}
                <Route element={<ProtectedRoute moduleSlug="customers" action="view" />}>
                    <Route path="/customers" element={<><Seo title="Customers" /><CustomerList /></>} />
                    <Route path="/customers/new" element={<><Seo title="New Customer" /><CustomerForm /></>} />
                    <Route path="/customers/edit/:id" element={<><Seo title="Edit Customer" /><EditCustomer /></>} />
                </Route>

                {/* General Settings */}
                <Route element={<ProtectedRoute moduleSlug="general-settings" action="view" />}>
                    <Route path="/settings/account" element={<><Seo title="Account Settings" /><AccountSettings /></>} />
                    <Route path="/settings/profile" element={<><Seo title="Profile Settings" /><ProfileSettings /></>} />
                </Route>

                {/* Website Settings */}
                <Route element={<ProtectedRoute moduleSlug="website-settings" action="view" />}>
                    <Route path="/settings/company-settings" element={<><Seo title="Company Settings" /><CompanySettings /></>} />
                    <Route path="/settings/localization" element={<><Seo title="Localization Settings" /><LocalizationSettings /></>} />
                </Route>

                {/* System Settings */}
                <Route element={<ProtectedRoute moduleSlug="system-settings" action="view" />}>
                    <Route path="/settings/email-settings" element={<><Seo title="Email Settings" /><EmailSettings /></>} />
                    <Route path="/settings/email-templates" element={<><Seo title="Email Templates" /><EmailTemplateList /></>} />
                    <Route path="/settings/signatures" element={<><Seo title="Signatures" /><SignatureList /></>} />
                    <Route path="/settings/reminders" element={<><Seo title="Reminders" /><Reminder /></>} />
                </Route>

                {/* Module Settings */}
                <Route element={<ProtectedRoute moduleSlug="module-settings" action="view" />}>
                    <Route path="/settings/module-settings/expense" element={<><Seo title="Module Settings - Expense" /><ExpenseSettings /></>} />
                    <Route path="/settings/module-settings/coustomer" element={<><Seo title="Module Settings - Customer" /><CoustomFields moduleName="customer" /></>} />
                    <Route path="/settings/module-settings/invoice" element={<><Seo title="Module Settings - Invoice" /><CoustomFields moduleName="invoice" /></>} />
                    <Route path="/settings/module-settings/quotations" element={<><Seo title="Module Settings - Quotations" /><QuotationSettings /></>} />
                    <Route path="/settings/module-settings/payment" element={<><Seo title="Module Settings - Payment" /><CoustomFields moduleName="payment" /></>} />
                    <Route path="/settings/module-settings/product" element={<><Seo title="Module Settings - Product" /><CoustomFields moduleName="product" /></>} />
                </Route>

                {/* Finance Settings */}
                <Route element={<ProtectedRoute moduleSlug="finance-settings" action="view" />}>
                    <Route path="/settings/bank-accounts" element={<><Seo title="Bank Accounts" /><BankAccountList /></>} />
                    <Route path="/settings/tax-rates" element={<><Seo title="Tax Rates" /><TaxRateList /></>} />
                    <Route path="/settings/tax-groups" element={<><Seo title="Tax Groups" /><TaxGroups /></>} />
                    <Route path="/settings/currencies" element={<><Seo title="Currencies" /><CurrencyList /></>} />
                </Route>

                {/* Master Settings */}
                <Route element={<ProtectedRoute moduleSlug="master-settings" action="view" />}>
                    <Route path="/settings/master-settings/sample-masters" element={<><Seo title="Sample Masters" /><SampleMasters /></>} />
                    <Route path="/settings/master-settings/page-formats" element={<><Seo title="Page Formats" /><PageFormats /></>} />
                </Route>

                {/* Purchase Order */}
                <Route element={<ProtectedRoute moduleSlug="purchase-orders" action="view" />}>
                    <Route path="/purchase-orders" element={<><Seo title="Purchase Orders" /><PurchaseOrderList /></>} />
                    <Route path="/purchase-orders/new" element={<><Seo title="New Purchase Order" /><CreatePurchaseOrder /></>} />
                    <Route path="/purchase-orders/edit/:id" element={<><Seo title="Edit Purchase Order" /><EditPurchaseOrder /></>} />
                    <Route path="/purchases-pendings" element={<><Seo title="Purchases Pendings" /><PurchasePendingList /></>} />
                </Route>

                {/* Purchase */}
                <Route element={<ProtectedRoute moduleSlug="purchase-list" action="view" />}>
                    <Route path="/purchases" element={<><Seo title="Purchases" /><PurchaseList /></>} />
                    {/* <Route path="/purchases/new" element={<><Seo title="New Purchase" /><CreatePurchase /></>} /> */}
                    <Route path="/purchases/edit/:id" element={<><Seo title="Edit Purchase" /><EditPurchase /></>} />
                    <Route path="/purchases/view/:id" element={<><Seo title="Purchase Overview" /><OverviewPurchase /></>} />
                    <Route path="/purchases/email/:id" element={<><Seo title="Email Purchase" /><EmailPurchase /></>} />
                </Route>

                {/* GRN */}
                <Route element={<ProtectedRoute moduleSlug="grn-list" action="view" />}>
                    <Route path="/grn" element={<><Seo title="GRN List" /><GrnList /></>} />
                    <Route path="/grn/create/:id" element={<><Seo title="Create GRN" /><CreateGrn /></>} />
                    <Route path="/grn/edit/:id" element={<><Seo title="Edit GRN" /><EditGrn /></>} />
                    <Route path="/grn/view/:id" element={<><Seo title="GRN Overview" /><OverviewGrn /></>} />
                </Route>

                {/* GRN Pendings */}
                <Route element={<ProtectedRoute moduleSlug="grn-pendings" action="view" />}>
                    <Route path="/grn-pendings" element={<><Seo title="GRN Pending List" /><GrnPendings /></>} />
                    {/* Same GRN pages, opened from GRN Pendings so they return there */}
                    <Route path="/grn-pendings/create/:id" element={<><Seo title="Create GRN" /><CreateGrn /></>} />
                    <Route path="/grn-pendings/edit/:id" element={<><Seo title="Edit GRN" /><EditGrn /></>} />
                    <Route path="/grn-pendings/view/:id" element={<><Seo title="GRN Overview" /><OverviewGrn /></>} />
                    <Route path="/grn-approvals" element={<><Seo title="GRN Approval List" /><GrnApprovalList /></>} />
                    <Route path="/grn/approve/:id" element={<><Seo title="GRN Approve view" /><GrnApprovalView /></>} />
                </Route>

                {/* IIR */}
                <Route element={<ProtectedRoute moduleSlug="iir" action="view" />}>
                    <Route path="/iir" element={<><Seo title="IIR List" /><IirList /></>} />
                    <Route path="/iir/edit/:id" element={<><Seo title="Edit IIR" /><EditIir /></>} />
                    <Route path="/iir/view/:id" element={<><Seo title="IIR Overview" /><OverviewIir /></>} />
                </Route>

                {/* GRN Pendings */}
                <Route element={<ProtectedRoute moduleSlug="iir-approve" action="view" />}>
                    <Route path="/iir-approve" element={<><Seo title="IIR Approval List" /><ApproveIirList /></>} />
                    <Route path="/iir-approve/approve/:id" element={<><Seo title="IIR Approve" /><ApproveIir /></>} />
                </Route>

                {/* Quality Testing */}
                <Route element={<ProtectedRoute moduleSlug="quality-testing-list" action="view" />}>
                    <Route path="/quality-testing" element={<><Seo title="Quality Testing" /><QualityTestingList /></>} />
                    <Route path="/quality-testing/test/:id" element={<><Seo title="Test Quality" /><TestQuality /></>} />
                </Route>

                <Route element={<ProtectedRoute moduleSlug="debit-notes" action="view" />}>
                    <Route path="/debit-notes" element={<><Seo title="Debit Notes" /><DebitNoteList /></>} />
                    <Route path="/debit-notes/new" element={<><Seo title="New Debit Note" /><CreateDebitNote /></>} />
                    <Route path="/debit-notes/view/:id" element={<><Seo title="Debit Notes Overview" /><OverviewDebit /></>} />
                </Route>

                <Route element={<ProtectedRoute moduleSlug="suppliers" action="view" />}>
                    <Route path="/suppliers" element={<><Seo title="Suppliers" /><SupplierList /></>} />
                </Route>

                <Route element={<ProtectedRoute moduleSlug="supplier-payments" action="view" />}>
                    <Route path="/supplier-payments" element={<><Seo title="Supplier Payments" /><SupplierPayments /></>} />
                </Route>

                {/* Finance & Accounting */}
                <Route element={<ProtectedRoute moduleSlug="finance" action="view" />}>
                    <Route path="/customer-voucher" element={<><Seo title="Customer Vouchers" /><CustomerVoucher /></>} />
                    <Route path="/supplier-voucher" element={<><Seo title="Supplier Vouchers" /><SupplierVoucher /></>} />
                    <Route path="/customer-payments" element={<><Seo title="Customer Payments" /><CustomerPayments /></>} />
                    <Route path="/supplier-payments" element={<><Seo title="Supplier Payments" /><SupplierPayments /></>} />
                    <Route path="/banking" element={<><Seo title="Banking" /><Banking /></>} />
                    <Route path="/banking/:bankId" element={<><Seo title="Banking" /><ReconcilationList /></>} />
                    <Route path="/expenses" element={<><Seo title="Expenses" /><ExpenseList /></>} />
                    <Route path="/expense-categories" element={<><Seo title="Expense Categories" /><ExpenseCategoryList /></>} />
                    <Route path="/assets" element={<><Seo title="Assets" /><AssetsList /></>} />
                    <Route path="/assets/add" element={<><Seo title="Add Assets" /><AssetForm /></>} />
                    <Route path="/assets/edit/:id" element={<><Seo title="Edit Assets" /><AssetForm /></>} />
                    <Route path="/transactions" element={<><Seo title="Transactions" /><BankTransactionList /></>} />
                    <Route path="/petty-cash" element={<><Seo title="Petty Cash" /><PettyCashList /></>} />
                </Route>

                {/* Roles & Permissions */}
                <Route element={<ProtectedRoute moduleSlug="manage-users" action="view" />}>
                    <Route path="/users" element={<><Seo title="Users" /><UserList /></>} />
                    <Route path="/roles" element={<><Seo title="Roles" /><RolesList /></>} />
                    <Route path="/roles/permissions/:id" element={<><Seo title="Role Permissions" /><RolePermissions /></>} />
                </Route>

                {/* Reports - Transaction */}
                <Route element={<ProtectedRoute moduleSlug="transaction-reports" action="view" />}>
                    <Route path="/reports/sales" element={<><Seo title="Sales Report" /><SalesReport /></>} />
                    <Route path="/reports/sales-return" element={<><Seo title="Sales Return Report" /><SalesReturnReport /></>} />
                    <Route path="/reports/purchase" element={<><Seo title="Purchase Report" /><PurchaseReport /></>} />
                    <Route path="/reports/purchase-order" element={<><Seo title="Purchase Order Report" /><PurchaseOrderReport /></>} />
                    <Route path="/reports/purchase-return" element={<><Seo title="Purchase Return Report" /><PurchaseReturnReport /></>} />
                    <Route path="/reports/quotation" element={<><Seo title="Quotation Report" /><QuotationReport /></>} />
                </Route>

                {/* Reports - Accounting */}
                <Route element={<ProtectedRoute moduleSlug="accounting-reports" action="view" />}>
                    <Route path="/reports/income" element={<><Seo title="Income Report" /><IncomeReport /></>} />
                    <Route path="/reports/expense" element={<><Seo title="Expense Report" /><ExpenseReport /></>} />
                </Route>

                {/* Reports - Inventory */}
                <Route element={<ProtectedRoute moduleSlug="item-reports" action="view" />}>
                    <Route path="/reports/inventory" element={<><Seo title="Inventory Report" /><InventoryReport /></>} />
                    <Route path="/reports/low-stock" element={<><Seo title="Low Stock Report" /><LowStockReport /></>} />
                    <Route path="/reports/out-of-stock" element={<><Seo title="Out Of Stock Report" /><OutOfStockReport /></>} />
                </Route>

                {/* Tools and Machines */}
                <Route element={<ProtectedRoute moduleSlug="tools-machines" action="view" />}>
                    <Route path="/tools" element={<><Seo title="tools" /><Tools /></>} />
                    <Route path="/assets-dummy" element={<><Seo title="assets" /><Assets /></>} />
                    <Route path="/machines" element={<><Seo title="machines" /><Machines /></>} />
                    <Route path="/instruments" element={<><Seo title="instruments" /><Instruments /></>} />
                    <Route path="/accpet-tools-machines" element={<><Seo title="accept tools" /><AcceptToolsRequests /></>} />
                    <Route path="/accept-tool-form" element={<><Seo title="accept tools" /><AcceptToolForm /></>} />
                    <Route path="/issue-tools" element={<><Seo title="issue tools" /><IssueTools /></>} />
                </Route>



                {/* Logout */}
                <Route element={<ProtectedRoute />}>
                    <Route path="/logout" element={<AdminLogout />} />
                </Route>
            </Route>

            {/* No Layout Routes ex: print,pdf,view */}
            <Route path="/view-invoice/:id" element={<ViewInvoice />} />
            <Route path="/view-eway-bill/:id" element={<ViewEwayBill />} />
            <Route path="/view-quotation/:id" element={<ViewQuotation />} />
            <Route path="/view-sale-order/:id" element={<SaleOrderReceipt />} />
            <Route path="/view-purchase/:id" element={<PurchaseReceipt />} />
            <Route path="/display-all-products" element={<DisplayProducts />} />


            {/* Error Routes */}
            <Route path="/unauthorized" element={<><Seo title="Unauthorized" /><Unauthorized /></>} />
        </Routes>
    );
};

export default AdminRoute;