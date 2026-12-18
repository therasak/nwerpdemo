export interface InvoicePaymentDetails {
    id: string,
    invoiceNumber: string,
    invoiceDate: string,
    customer?: {
        id: string;
        name: string;
        email?: string;
        phone?: string;
        image?: string;
        voucherBalance?: number;
    } | null;
    totalAmount: number,
    referenceNo: string,
    status: string,
    payment: {
        isFullyPaid: boolean,
        isPartiallyPaid: boolean,
        paymentCount: number,
        remaining: number,
        totalPaid: number
    },
    currency?: {
        symbol: string,
        amount: number
    }
    paymentMethods: PaymentMethod[],
}

export interface PaymentMethod {
    id: string;
    name: string;
    slug: string;
    status: boolean;
}

export interface InvoicePaymentFormData {
    invoiceId: string,
    received_on: Date | null,
    amount: string,
    payment_method: string | null,
    payValue: number;
    bankId: string | null,
    notes: string | null
}