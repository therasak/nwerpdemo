import Constants from '@constants/api';
import useDateFormatter from '@hooks/useDateFormatter';
import type { RootState } from '@store/index';
import axios from 'axios';
import {
    Calendar,
    Clock,
    Users,
    FileText,
    ShoppingCart,
    Truck,
    Receipt,
    LayoutGrid,
    ArrowRight,
    User,
    Package,
    BarChart2,
    BadgeDollarSign,
    CreditCard,
    Store,
    ClipboardList,
    Clock10,
    WatchIcon,
    // AlertCircle 
} from 'lucide-react';
import { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import dashboardBg from '@assets/images/dashboard-img.svg';
import { CardItem } from '@components/admin/dashboard/CardItem';
import { DashboardCard } from '@components/admin/dashboard/DashboardCard';
import Table from '@components/admin/Table';
import type {
    CustomersShape,
    DepartmentStats,
    PirchartShape,
    PurchaseStats,
    RecentInvoices,
    RecentPayments,
    RecentPurchase,
    SaleStats,
    SuppliersShape
} from '@models/dashboard';
import TableRow from '@components/admin/TableRow';
import InvoiceStatusBadge from '@components/admin/InvoiceStatusBadge';
import { useCurrencyFormatter } from '@hooks/useCurrencyFormatter';
import PaymentModeBadge from '@components/admin/PaymentModeBadge';
import { useNavigate } from 'react-router-dom';
import LoaderSpinner from '@components/admin/LoaderSpinner';
import ProfileCard from '@components/admin/ProfileImage';
import ApexGradientPie from '@components/admin/dashboard/ApexGradientPie';
import MultiLineAreaChart from '@components/admin/MultiLineAreaChart';

interface DashboardData {
    totalInvoiceCount: number;
    totalSaleOrderCount: number;
    totalMRINProductionCount: number;
    totalMRINApprovalCount: number;
    totalTestingFlowCount: number;
    totalProductCount: number;
    totalCustomerCount: number;
    totalSupplierCount: number;
    lastFiveCustomers: CustomersShape[];
    lastFiveSuppliers: SuppliersShape[];
    lastFiveInvoices: RecentInvoices[];
    lastFivePayments: RecentPayments[];
    lastFivePurchases: RecentPurchase[];
    sales: SaleStats;
    purchases: PurchaseStats;
    graph1: PirchartShape[];
    graph2: GraphItem[];
    stats: DepartmentStats;
}

interface DashboardDataResponse {
    data: DashboardData
}

interface GraphItem {
    month: string;
    purchases: number;
    sales: number;
}

const DashboardPage: React.FC = () => {

    const { user, token } = useSelector((state: RootState) => state.auth);
    const [time, setTime] = useState<Date>(new Date());
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const { formatDate } = useDateFormatter();
    const { format } = useCurrencyFormatter();
    const navigate = useNavigate();
    const [isLoading, setIsLoading] = useState(false);
    const [dashboardData, setDashboardData] = useState<DashboardData>({
        totalInvoiceCount: 0,
        totalSaleOrderCount: 0,
        totalMRINProductionCount: 0,
        totalMRINApprovalCount: 0,
        totalTestingFlowCount: 0,
        totalProductCount: 0,
        totalCustomerCount: 0,
        totalSupplierCount: 0,
        lastFiveCustomers: [],
        lastFiveSuppliers: [],
        lastFiveInvoices: [],
        lastFivePayments: [],
        lastFivePurchases: [],
        sales: {
            totalSalesAmount: 0,
            totalDueAmount: 0,
            receivedAmount: 0,
            quotationCount: 0
        },
        purchases: {
            totalPurchasesAmount: 0,
            totalPaidPurchases: 0,
            totalDuePurchases: 0,
            debitNoteCount: 0
        },
        graph1: [],
        graph2: [],
        stats: {
            totalSaleOrder: 0,
            totalSaleOrderPendings: 0,
            totalSaleOrderCompleted: 0,
            totalMRIN: 0,
            totalMRINPendings: 0,
            totalMRINCompleted: 0,
            totalRouteCard: 0,
            totalRouteCardPendings: 0,
            totalRouteCardCompleted: 0,
            totalEIN: 0,
            totalEINPendings: 0,
            totalEINCompleted: 0,
            totalPurchase: 0,
            totalPurchasePendings: 0,
            totalPurchaseCompleted: 0,
            totalPurchaseOrder: 0,
            totalPurchaseOrderPendings: 0,
            totalPurchaseOrderCompleted: 0,
        }
    });
    let pieChartData: any = [];
    if (dashboardData.graph1.length > 0) {
        pieChartData = dashboardData.graph1.map((item) => ({
            id: item.name,
            value: item.totalQty,
            label: item.name
                .split(" ")
                .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
                .join(" "),
        }));
    }

    let purchaseAndSaleChartData: any = [];
    if (dashboardData.graph2.length > 0) {
        //2 data set purchase and sale
        purchaseAndSaleChartData[0] = dashboardData.graph2.map((item) => item.purchases);
        purchaseAndSaleChartData[1] = dashboardData.graph2.map((item) => item.sales);
    }

    const department = [
        {
            name: "Sales Orders",
            onTrack: dashboardData.stats.totalSaleOrder,
            delayed: dashboardData.stats.totalSaleOrderPendings,
            completed: dashboardData.stats.totalSaleOrderCompleted
        },
        {
            name: "MRIN Production",
            onTrack: dashboardData.stats.totalMRIN,
            delayed: dashboardData.stats.totalMRINPendings,
            completed: dashboardData.stats.totalMRINCompleted
        },
        {
            name: "Route Card Testing",
            onTrack: dashboardData.stats.totalRouteCard,
            delayed: dashboardData.stats.totalRouteCardPendings,
            completed: dashboardData.stats.totalRouteCardCompleted
        },
        {
            name: "Excess Issue Note",
            onTrack: dashboardData.stats.totalEIN,
            delayed: dashboardData.stats.totalEINPendings,
            completed: dashboardData.stats.totalEINCompleted
        },
        {
            name: "Purchase Order",
            onTrack: dashboardData.stats.totalPurchaseOrder,
            delayed: dashboardData.stats.totalPurchaseOrderPendings,
            completed: dashboardData.stats.totalPurchaseOrderCompleted
        },
        {
            name: "Purchase",
            onTrack: dashboardData.stats.totalPurchase,
            delayed: dashboardData.stats.totalPurchasePendings,
            completed: dashboardData.stats.totalPurchaseCompleted
        },
        {
            name: "GRN",
            onTrack: dashboardData.stats.totalPurchase,
            delayed: dashboardData.stats.totalPurchasePendings,
            completed: dashboardData.stats.totalPurchaseCompleted
        },
    ];

    // Add this calculation before rendering
    const totalCompleted = department.reduce((sum, dept) => sum + dept.completed, 0);
    const totalPending = department.reduce((sum, dept) => sum + dept.delayed, 0);
    const totalInProgress = department.reduce((sum, dept) => sum + dept.onTrack, 0);

    const pieChartData2 = [
        {
            id: "completed",
            label: "Completed",
            value: totalCompleted || 0
        },
        {
            id: "pending",
            label: "Pending",
            value: totalPending || 0
        },
        {
            id: "inProgress",
            label: "In Progress",
            value: totalInProgress || 0
        },
    ];

    useEffect(() => {
        // Set up an interval to update the time every minute
        const timer = setInterval(() => setTime(new Date()), 60000);

        // Cleanup function to clear the interval when the component unmounts
        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        fetchDashboardData();
    }, []);

    const getGreeting = (): string => {
        const hour = new Date().getHours();

        if (hour < 12) return "Good Morning";
        if (hour < 18) return "Good Afternoon";
        return "Good Evening";
    };
    const fetchDashboardData = async () => {
        try {
            setIsLoading(true);
            const response = await axios.get<DashboardDataResponse>(Constants.GET_DASHBOARD_DATA_URL, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (response.data) {
                setDashboardData(prev => ({ ...prev, ...response.data.data }));
            }
        } catch (error) {

        } finally {
            setIsLoading(false);
        }
    }

    const formattedTime: string = time.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
    });

    if (isLoading) {
        return (
            <div className='p-4 md:p-6 bg-gray-50 min-h-full font-sans flex items-center justify-center'>
                <LoaderSpinner />
            </div>
        );
    }
    return (
        <div className="px-4 py-2 bg-gray-50 min-h-full font-sans border border-gray-200 rounded-md">
            <h1 className="text-xl md:text-2xl font-bold text-gray-600">Dashboard</h1>

            <div className="mt-2 p-4 bg-purple-600 text-white rounded-xl shadow flex justify-between">
                <div>
                    <h2 className="text-2xl font-bold">{getGreeting()}, {user?.firstName + ' ' + user?.lastName || 'Guest'}</h2> {/* Use optional chaining and fallback */}
                    <p className="mt-1">Welcome back! Stay on top of your invoices and customers today.</p>
                    <div className="flex items-center mt-2 text-sm opacity-90">
                        <Calendar size={16} className="mr-2" />
                        <span>{formatDate(time, systemSettings?.dateFormat.format || 'd-m-Y')}</span>
                        <Clock size={16} className="ml-4 mr-2" />
                        <span>{formattedTime}</span>
                    </div>
                </div>
                <img src={dashboardBg} className='w-30' />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mt-4 w-full">
                <DashboardCard title="Overview" icon={<LayoutGrid className="w-6 h-6" />}>
                    <CardItem
                        icon={<User className="w-5 h-5 text-purple-600" />}
                        label="Customers"
                        value={dashboardData.totalCustomerCount || 0}
                        color="purple"
                    />
                    <CardItem
                        icon={<Truck className="w-5 h-5 text-green-600" />}
                        label="Suppliers"
                        value={dashboardData.totalSupplierCount || 0}
                        color="green"
                    />
                </DashboardCard>

                <DashboardCard title="Sales Statistics" icon={<BarChart2 className="w-6 h-6" />}>
                    <CardItem
                        icon={<BadgeDollarSign className="w-5 h-5 text-purple-600" />}
                        label="Total Sales"
                        value={format(dashboardData.sales.totalSalesAmount || 0)}
                        color="purple"
                    />
                    <CardItem
                        icon={<CreditCard className="w-5 h-5 text-green-600" />}
                        label="Paid Amount"
                        value={format(dashboardData.sales.receivedAmount || 0)}
                        color="green"
                    />
                    {/* <CardItem icon={<AlertCircle className="w-5 h-5 text-red-600" />} label="Amount Due" value={format(dashboardData.sales.totalDueAmount || 0)} color="red" /> */}
                    {/* <CardItem icon={<FileText className="w-5 h-5 text-blue-600" />} label="Quotations" value={dashboardData.sales.quotationCount} color="blue" /> */}
                </DashboardCard>

                <DashboardCard title="Purchase Statistics" icon={<ShoppingCart className="w-6 h-6" />}>
                    <CardItem
                        icon={<FileText className="w-5 h-5 text-purple-600" />}
                        label="Total Purchases"
                        value={format(dashboardData.purchases.totalPurchasesAmount || 0)}
                        color="purple"
                    />
                    <CardItem
                        icon={<CreditCard className="w-5 h-5 text-green-600" />}
                        label="Paid Amount"
                        value={format(dashboardData.purchases.totalPaidPurchases || 0)}
                        color="green"
                    />
                    {/* <CardItem icon={<AlertCircle className="w-5 h-5 text-red-600" />} label="Amount Due" value={format(dashboardData.purchases.totalDuePurchases || 0)} color="red" /> */}
                    {/* <CardItem icon={<FileText className="w-5 h-5 text-blue-600" />} label="Debit Notes" value={dashboardData.purchases.debitNoteCount} color="blue" /> */}
                </DashboardCard>
            </div>

            <div className="mt-6">
                <h2 className="text-lg font-semibold text-gray-600 mb-3">
                    Quick Summary
                </h2>

                <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">

                    {/* Reusable Card */}
                    {[
                        {
                            label: "Products",
                            value: dashboardData.totalProductCount,
                            icon: <Package className="w-6 h-6 text-yellow-600" />,
                            bg: "bg-yellow-100",
                        },
                        {
                            label: "Sale Order",
                            value: dashboardData.totalSaleOrderCount,
                            icon: <Store className="w-6 h-6 text-green-600" />,
                            bg: "bg-green-100",
                        },
                        {
                            label: "Invoices",
                            value: dashboardData.totalInvoiceCount,
                            icon: <Receipt className="w-6 h-6 text-blue-600" />,
                            bg: "bg-blue-100",
                        },
                        {
                            label: "MRIN Production Pendings",
                            value: dashboardData.totalMRINProductionCount,
                            icon: <WatchIcon className="w-6 h-6 text-purple-600" />,
                            bg: "bg-purple-100",
                        },
                        {
                            label: "MRIN Approval Pendings",
                            value: dashboardData.totalMRINApprovalCount,
                            icon: <Clock10 className="w-6 h-6 text-red-600" />,
                            bg: "bg-red-100",
                        },
                        {
                            label: "Route Card Testing Pendings",
                            value: dashboardData.totalTestingFlowCount,
                            icon: <ClipboardList className="w-6 h-6 text-gray-600" />,
                            bg: "bg-gray-100",
                        },
                    ].map((item, index) => (
                        <div
                            key={index}
                            className="bg-white border border-gray-200 rounded-xl p-4 hover:shadow-md transition flex flex-col justify-between min-h-27.5"
                        >
                            <div className="flex items-center gap-3">
                                <div className={`p-2 rounded-lg ${item.bg}`}>
                                    {item.icon}
                                </div>

                                <p className="text-sm text-gray-600 leading-tight wrap-break-word">
                                    {item.label}
                                </p>
                            </div>

                            <h3 className="text-2xl font-bold text-gray-700 mt-2 text-center">
                                {item.value || 0}
                            </h3>
                        </div>
                    ))}
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-6">

                {/* PIE CHART */}
                <div className="bg-white p-4 rounded-xl border border-gray-200">
                    <h2 className="text-lg font-semibold text-gray-600 mb-4">
                        Overall Progress
                    </h2>

                    <div className="flex justify-center">
                        <ApexGradientPie
                            data={pieChartData2}
                            height={260}
                            width={260}
                            colors={["#2563EB", "#F59E0B", "#9CA3AF"]}
                        />
                    </div>

                    {/* Legend */}
                    {/* <div className="mt-4 space-y-2 text-sm">
                        {pieChartData2.map((item) => (
                            <div key={item.id} className="flex justify-between">
                                <span>{item.label}</span>
                                <span className="font-semibold">{item.value}%</span>
                            </div>
                        ))}
                    </div> */}
                </div>

                {/* DEPARTMENT PERFORMANCE */}
                <div className="bg-white p-4 rounded-xl border border-gray-200">
                    <h2 className="text-lg font-semibold text-gray-600 mb-4">
                        Department Performance
                    </h2>

                    <table className="w-full text-sm">
                        <thead>
                            <tr className="text-gray-500 text-left">
                                <th>Department</th>
                                <th className='text-center'>Total</th>
                                <th className='text-center'>Pendings</th>
                                <th className='text-center'>Completed</th>
                            </tr>
                        </thead>

                        <tbody className="text-gray-700">
                            {department.map((dept, index) => (
                                <tr key={index} className="border-t">
                                    <td className="py-2">{dept.name}</td>
                                    <td className="text-blue-600 text-center font-semibold">{dept.onTrack}</td>
                                    <td className="text-yellow-600 text-center font-semibold">{dept.delayed}</td>
                                    <td className="text-green-600 text-center font-semibold">{dept.completed}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

            </div>

            {/* Chart */}
            <div className="grid grid-cols-10 gap-4 mt-4">
                <div className="col-span-7 bg-white p-4 rounded-xl border border-gray-200">
                    <h2 className='text-lg font-semibold text-gray-600'>
                        Sales by Month
                    </h2>
                    <MultiLineAreaChart
                        data={purchaseAndSaleChartData}
                        seriesNames={["Purchase", "Sales"]}
                        categories={dashboardData.graph2.map((item) => item.month)}
                        color={["#60A5FA", "#34D399"]}
                    />

                </div>
                <div className="col-span-3 bg-white p-4 rounded-xl border border-gray-200">
                    <div className="flex flex-col items-center">
                        <h2 className="text-lg font-semibold mb-2 text-gray-600">
                            Top 5 Products by Sales
                        </h2>
                        <ApexGradientPie
                            data={pieChartData.length ? pieChartData : [{ id: "No Data", label: "No Data", value: 1 }]}
                            height={300}
                            width={300}
                            colors={pieChartData.length ? ["#4F46E5", "#22C55E", "#F59E0B", "#EF4444", "#0EA5E9"] : ["#E5E7EB"]}
                        />
                    </div>
                </div>
            </div>
            {/* Customers & suppliers */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                {/* Customers */}
                <div className="customers bg-white p-4 rounded-xl border border-gray-200">
                    {/* Header */}
                    <div className="flex items-center justify-between mb-4">
                        <h4 className="text-lg font-semibold text-gray-600 flex items-center gap-3">
                            <span className="p-2 rounded-full bg-purple-100 border border-purple-200 shadow-sm flex items-center justify-center transition-all duration-300 hover:shadow-md">
                                <Users className="w-4 h-4 text-purple-600" />
                            </span>
                            Recent Customers
                        </h4>
                        <button
                            onClick={() => navigate("/admin/customers")}
                            className="text-sm text-purple-600 hover:text-white hover:bg-purple-600 px-3 py-1 rounded-md flex items-center gap-1 transition-all duration-300">
                            View all <ArrowRight className="w-4 h-4" />
                        </button>
                    </div>


                    {/* Table */}
                    <Table headers={["#", "Name", "Phone", "Created On"]}>
                        {dashboardData.lastFiveCustomers && dashboardData.lastFiveCustomers.map((customer, index) => (
                            <TableRow
                                key={customer._id}
                                row={customer}
                                index={index + 1}
                                columns={[
                                    <ProfileCard
                                        // imageUrl={customer.imageUrl}
                                        name={customer.code}
                                        // email={customer.email}
                                    />,
                                    customer.phone,
                                    formatDate(customer.createdAt, systemSettings?.dateFormat.format || 'd-m-Y'),
                                ]}
                            />
                        ))}
                        {!dashboardData.lastFiveCustomers.length && (
                            <tr>
                                <td colSpan={6} className="text-center py-6 text-gray-500 font-medium">
                                    <Users className="w-6 h-6 mx-auto mb-2 text-gray-400" />
                                    No customers found
                                </td>
                            </tr>
                        )}
                    </Table>
                </div>

                {/* Suppliers */}
                <div className="suppliers bg-white p-4 rounded-xl border border-gray-200">
                    {/* Header */}
                    <div className="flex items-center justify-between mb-4">
                        <h4 className="text-lg font-semibold text-gray-600 flex items-center gap-3">
                            <span className="p-2 rounded-full bg-green-100 border border-green-200 shadow-sm flex items-center justify-center transition-all duration-300 hover:shadow-md">
                                <Truck className="w-4 h-4 text-green-600" />
                            </span>
                            Recent Suppliers
                        </h4>
                        <button
                            onClick={() => navigate("/admin/suppliers")}
                            className="text-sm text-green-600 hover:text-white hover:bg-green-600 px-3 py-1 rounded-md flex items-center gap-1 transition-all duration-300">
                            View all <ArrowRight className="w-4 h-4" />
                        </button>
                    </div>


                    {/* Table */}
                    <Table headers={["#", "Name", "Phone", "Created On"]}>
                        {dashboardData.lastFiveSuppliers && dashboardData.lastFiveSuppliers.map((supplier, index) => (
                            <TableRow
                                key={supplier._id}
                                row={supplier}
                                index={index + 1}
                                columns={[
                                    <ProfileCard
                                        imageUrl={supplier.profileImageUrl}
                                        name={supplier.name}
                                        // email={supplier.email}
                                    />,
                                    supplier.phone,
                                    formatDate(supplier.createdAt, systemSettings?.dateFormat.format || 'd-m-Y'),
                                ]}
                            />
                        ))}
                        {!dashboardData.lastFiveSuppliers.length && (
                            <tr>
                                <td colSpan={6} className="text-center py-6 text-gray-500 font-medium">
                                    <Truck className="w-6 h-6 mx-auto mb-2 text-gray-400" />
                                    No suppliers found
                                </td>
                            </tr>
                        )}
                    </Table>
                </div>
            </div>
            <div className="invoices bg-white rounded-xl p-4  border border-gray-200 mt-4">
                {/* Header */}
                <div className="flex items-center justify-between mb-4">
                    <h4 className="text-lg font-semibold text-gray-600 flex items-center gap-3">
                        <span className="p-2 rounded-full bg-blue-100 border border-blue-200 shadow-sm flex items-center justify-center transition-all duration-300 hover:shadow-md">
                            <Receipt className="w-4 h-4 text-blue-600" />
                        </span>
                        Recent Invoices
                    </h4>
                    <button
                        onClick={() => navigate("/admin/invoices")}
                        className="text-sm text-blue-600 hover:text-white hover:bg-blue-600 px-3 py-1 rounded-md flex items-center gap-1 transition-all duration-300">
                        View all <ArrowRight className="w-4 h-4" />
                    </button>
                </div>


                {/* Table */}
                <Table headers={["#", "Invoice No", "Customer", "Amount", "Status", "Created On",]}>
                    {dashboardData.lastFiveInvoices &&
                        dashboardData.lastFiveInvoices.map((invoice, index) => (
                            <TableRow
                                key={invoice._id}
                                index={index + 1}
                                row={invoice}
                                columns={[
                                    invoice.invoiceNumber,
                                    <ProfileCard
                                        // imageUrl={invoice.customer.imageUrl}
                                        name={invoice.customer?.code}
                                        // email={invoice.customer.email}
                                    />,
                                    `${invoice.currencySymbol}${format(invoice.totalAmount)}`,
                                    <InvoiceStatusBadge status={invoice.status} />,
                                    formatDate(
                                        invoice.createdAt,
                                        systemSettings?.dateFormat.format || "d-m-Y"
                                    ),
                                ]}
                            />
                        ))}

                    {/* Empty State */}
                    {!dashboardData.lastFiveInvoices?.length && (
                        <tr>
                            <td colSpan={6} className="text-center py-8 text-gray-500 font-medium">
                                <Receipt className="w-6 h-6 mx-auto mb-2 text-gray-400" />
                                No invoices found
                            </td>
                        </tr>
                    )}
                </Table>
            </div>
            {/* Recent Transactions & Recent Purchases */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                <div className="recent-transactions bg-white p-4 rounded-xl border border-gray-200">
                    {/* Header */}
                    <div className="flex items-center justify-between mb-4">
                        <h4 className="text-lg font-semibold text-gray-600 flex items-center gap-3">
                            <span className="p-2 rounded-full bg-purple-100 border border-purple-300 shadow-sm flex items-center justify-center transition-all duration-300 hover:shadow-md">
                                <Receipt className="w-4 h-4 text-purple-600" />
                            </span>
                            Recent Invoice Payments
                        </h4>
                    </div>


                    {/* Table */}
                    <Table headers={["#", "Invoice No", "Amount", "Payment Method"]}>
                        {dashboardData.lastFivePayments && dashboardData.lastFivePayments.map((payment, index) => (
                            <TableRow
                                key={payment._id}
                                row={payment}
                                index={index + 1}
                                columns={[
                                    payment.invoice?.invoiceNumber,
                                    `${payment.invoice?.currencySymbol}${format(payment.invoice?.totalAmount)}`,
                                    <PaymentModeBadge mode={payment.payment_method.name} />
                                ]}
                            />
                        ))}
                        {!dashboardData.lastFivePayments.length && (
                            <tr>
                                <td colSpan={6} className="text-center py-6 text-gray-500 font-medium">
                                    <Receipt className="w-6 h-6 mx-auto mb-2 text-gray-400" />
                                    No payments found
                                </td>
                            </tr>
                        )}
                    </Table>
                </div>

                {/* Purchases */}
                <div className="purchases bg-white p-4 rounded-xl border border-gray-200 ">
                    {/* Header */}
                    <div className="flex items-center justify-between mb-4">
                        <h4 className="text-lg font-semibold text-gray-600 flex items-center gap-3">
                            <span className="p-2 rounded-full bg-green-100 border border-green-300 flex items-center justify-center transition-all duration-300 hover:shadow-md">
                                <ShoppingCart className="w-4 h-4 text-green-600" />
                            </span>
                            Recent Purchases
                        </h4>
                        <button
                            onClick={() => navigate("/admin/purchases")}
                            className="text-sm text-green-600 hover:text-white hover:bg-green-600 px-3 py-1 rounded-md flex items-center gap-1 transition-all duration-300">
                            View all <ArrowRight className="w-4 h-4" />
                        </button>
                    </div>


                    {/* Table */}
                    <Table headers={["#", "Purchase No", "Supplier", "Amount"]}>
                        {dashboardData.lastFivePurchases && dashboardData.lastFivePurchases.map((purchase, index) => (
                            <TableRow
                                key={purchase._id}
                                row={purchase}
                                index={index + 1}
                                columns={[
                                    purchase.purchaseId,
                                    <ProfileCard
                                        imageUrl={purchase.vendor?.profileImage ?? ""}
                                        name={purchase.vendor?.name ?? ""}
                                        // email={purchase.vendor?.email ?? ""}
                                    />,
                                    `${purchase.currencySymbol}${format(purchase.totalAmount)}`
                                ]}
                            />
                        ))}
                        {!dashboardData.lastFivePurchases.length && (
                            <tr>
                                <td colSpan={6} className="text-center py-6 text-gray-500 font-medium">
                                    <ShoppingCart className="w-6 h-6 mx-auto mb-2 text-gray-400" />
                                    No purchases found
                                </td>
                            </tr>
                        )}
                    </Table>
                </div>
            </div>
        </div>
    );
};

export default DashboardPage;
