export interface Asset {
    _id?: number;
    // serialNo: string;
    category: string;
    name: string;
    date: string;
    description: string;
    quantity: number;
    uom: {
        unit_name: string;
    };
    unitPrice: number;
    purchaseValue: number;
    supplierName: string;
    gst: number;
    gstAmount: number;
    total: number;
    createdAt?: string;
    updatedAt?: string;
}

export interface AssetFormData {
    // serialNo: string;
    category: string;
    name: string;
    date: string;
    description: string;
    quantity: number;
    uom: string;
    unitPrice: number;
    supplierName: string;
    gst: number;
}