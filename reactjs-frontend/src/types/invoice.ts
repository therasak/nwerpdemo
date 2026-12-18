export interface Item {
    id: string;
    name: string;
    unit: string;
    productId?: {
        id: string;
        name: string;
        supplier_part_number: string;
        description:string
    };
    qty: number;
    mrin?: {
        mrinNumber: string;
        id: string;
    };
    rate: number;
    discount: number;
    tax: number;
    tax_group_id: string;
    discount_type: string | 'Fixed' | 'Percentage';
    discount_value: number | null;
    amount: number;
    hsn_number: string;
}

export interface InvoiceData {
    id: string;
    invoiceNumber: string;
    invoiceDate: string;
    saleOrder?: {
        saleOrderNumber: string;
        saleOrderDate: string;
    } | null;
    dueDate: string;
    referenceNo: string;
    deliveryNote: string;
    buyersOrderNo: string;
    dispatchDocNo: string;
    dispatchThrough: string;
    termsOfDelivery: string;
    status: string;
    payment_method: string;
    taxableAmount: number;
    totalDiscount: number;
    vat: number;
    TotalAmount: number;
    items: Item[];
    billFrom: {
        id: string;
        name: string;
        gstin?:string;
        email: string;
        phone: string | null;
        address: string | null;
        image: string | null;
    },
    billTo: {
        id: string;
        name: string;
        email: string;
        gstin?:string;
        phone: string | null;
        billingAddress: {
            name: string;
            addressLine1: string;
            addressLine2: string;
            city: string;
            state: string;
            country: string;
            pincode: string;
        }
        image: string | null;
    },
    bank?: {
        id: string;
        accountHoldername: string;
        bankName: string;
        branchName: string;
        accountNumber: string;
        IFSCCode: string;
    },
    notes: string;
    termsAndCondition: string;
    isRecurring: boolean;
    recurring: 'daily' | 'weekly' | 'monthly' | 'yearly' | null;
    recurringDuration: number | null;
    sign_type: 'digitalSignature' | 'eSignature';
    signature: {
        id: string;
        name: string;
        image: string | null;
    },
    createdAt: string;
    updatedAt: string;
}