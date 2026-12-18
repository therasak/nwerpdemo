export interface PurchaseShape {
    id: string;
    purchaseId: string;
    debitNoteId: string;
    purchaseOrderId: string;
    purchaseDate: string;
    dueDate: string;
    referenceNo: string | null;
    status: string;
    grnNumber: string;
    grnDate: string;
    grnApproval?: boolean;
    billOfEntry: string;
    invoiceNumber: string;
    invoiceDate: Date | null;
    traceability: string[];
    paymentMode: string;
    taxableAmount: number;
    totalDiscount: number;
    totalTax: number;
    totalAmount: number;
    paidAmount: number;
    balanceAmount: number;
    items: Item[];
    billFrom: {
        id: string;
        name: string;
        email: string;
        phone: string;
        address: string | null;
        profileImage: string;
    }
    billTo: {
        id: string;
        supplier_name: string;
        supplier_email: string;
        supplier_phone: string;
        supplier_address: string | null;
        fc_id?: string;
        supplier_gst?: string;
        profileImage: string;
    }
    notes: string | null;
    termsOfDelivery: string | null;
    termsAndCondition: string | null;
    termsOfPayment: string | null;
    dispatchedThrough: string | null;
    destination: string | null;
    currency?: any,
    sign_type: string;
    signature: {
        name: string;
        image: string;
    }
    bank: {
        name: string;
        accountNumber: string;
        accountHolderName: string;
        ifscCode: string;
        branchName: string;
    }
    grnRemarks: string;
    breakdownDetails?: {
        productId: string;
        productName: string | null;
        quantity: number;
        traceability: string;
        note?: string;
    }[];
    taxBreakdown?: {
        taxName: string;
        rate: number;
        amount: number;
    }[];
    amortization?: number;
    freight?: number;
    createdAt: string;
    createdBy?: {
        name: string;
    }
}

export interface Item {
    id: string;
    product: {
        id: string;
        name: string;
    }
    name: string;
    description?: string;
    code?: string;
    manufacturer?: string | null;
    hsn_number?: string;
    unit: string;
    qty: number;
    qtyReceived?: number;
    rate: number;
    discount: number;
    tax: number;
    discount_type: string | 'Fixed' | 'Percentage';
    discount_value: number | null;
    amount: number;
    iir: {
        id: string,
        iirNumber: string,
        iirDate: string,
        acceptedQty: string,
        rejectedQty: string,
        iirRemarks: string
    }
    taxBreakdown?: {
        taxName: string;
        rate: number;
        amount: number;
    }[];
}

export interface PendingPurchase {
    id: string;
    purchaseId: string;
    referenceNo: string | null;
    purchaseDate: string;
    status: string;
    grnNumber?: string;
    totalAmount: number;
    vendor: {
        id: string;

    }
    currency: {
        symbol: string,
        amount: number
    }
    payment: {
        amount: number;
        paidAmount: number;
        dueAmount: number;
        paymentDate: string | null;
    }
}