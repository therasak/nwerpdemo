export type TransportMode = 'Road' | 'Rail' | 'Air' | 'Ship';

export interface EwayBillParty {
    gstin?: string;
    tradeName?: string;
    addressLine1?: string;
    addressLine2?: string;
    place?: string;
    pincode?: string;
    stateCode?: string;
}

export interface EwayBillDetails {
    id: string;
    invoiceId: string;
    invoiceNumber: string;

    ewayBillNumber: string;
    ewayBillDate: string;
    validUpto: string;

    status: 'ACT' | 'CNL';
    alert?: string;

    fromParty?: EwayBillParty;
    toParty?: EwayBillParty;

    transportMode: TransportMode;
    vehicleNumber?: string;
    transporterId?: string;
    transporterName?: string;
    transportDocumentNumber?: string;
    transportDocumentDate?: string;

    approximateDistance: number;

    generatedBy?: string;
    generatedAt?: string;

    cancelledAt?: string | null;
    cancellationReason?: string;

    extendedTimes?: number;
}

export interface EwayBillPrintItem {
    name: string;
    description?: string;
    hsn_number?: string;
    qty: number;
    unit?: string;
    rate: number;
    amount: number;
    tax?: number;
}

export interface EwayBillPrintInvoice {
    id: string;
    invoiceNumber: string;
    invoiceDate: string;
    taxableAmount: number;
    totalDiscount: number;
    vat: number;
    TotalAmount: number;
    items: EwayBillPrintItem[];
}

export interface EwayBillPrintDetails {
    ewayBill: EwayBillDetails;
    invoice: EwayBillPrintInvoice;
}

export interface EwayBillFormData {
    invoiceId: string;
    transportMode: TransportMode | '';
    vehicleNumber: string;
    transporterId: string;
    transporterName: string;
    transportDocumentNumber: string;
    transportDocumentDate: Date | null;
    approximateDistance: string;
}
