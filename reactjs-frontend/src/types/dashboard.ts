export interface CustomersShape {
    _id: string;
    name: string;
    code?: string;
    email: string;
    phone: string | null;
    address: string | null;
    imageUrl: string | null;
    createdAt: string;
}

export interface SuppliersShape {
    _id: string;
    name: string;
    email: string;
    phone: string | null;
    profileImageUrl: string | null;
    createdAt: string;
}

export interface RecentInvoices {
    _id: string;
    invoiceNumber: string;
    totalAmount: number;
    status: string;
    customer: {
        id: string;
        name: string;
        code?: string;
        email: string;
        phone: string | null;
        imageUrl: string | null;
    };
    currencySymbol: string;
    createdAt: string;
}

export interface RecentPurchase {
    _id: string;
    purchaseId: string;
    totalAmount: number;
    status: string;
    vendor: {
        id: string;
        name: string;
        email: string;
        phone: string | null;
        profileImage: string | null;
    };
    currencySymbol: string;
    createdAt: string;
}

export interface RecentPayments {
    _id: string;
    paymentId: string;
    amount: number;
    payment_method: {
        id: string;
        name: string;
    };
    received_on: string;
    invoice: {
        id: string;
        invoiceNumber: string;
        totalAmount: number;
        currencySymbol: string;
    }
    createdAt: string;
}

export interface SaleStats {
    totalSalesAmount: number;
    totalDueAmount: number;
    receivedAmount: number;
    quotationCount: number;
}

export interface PurchaseStats {
    totalPurchasesAmount: number;
    totalPaidPurchases: number;
    totalDuePurchases: number;
    debitNoteCount: number;
}

export interface PirchartShape {
    totalQty: number;
    totalSales: number;
    name: string;
}

export interface DepartmentStats {
    totalSaleOrder: number,
    totalSaleOrderPendings: number,
    totalSaleOrderCompleted: number,
    totalMRIN: number,
    totalMRINPendings: number,
    totalMRINCompleted: number,
    totalRouteCard: number,
    totalRouteCardPendings: number,
    totalRouteCardCompleted: number,
    totalEIN: number,
    totalEINPendings: number,
    totalEINCompleted: number,
    totalPurchase: number,
    totalPurchasePendings: number,
    totalPurchaseCompleted: number,
    totalPurchaseOrder: number,
    totalPurchaseOrderPendings: number,
    totalPurchaseOrderCompleted: number,
}