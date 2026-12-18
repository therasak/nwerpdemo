export interface ProductFormData {
    item_type: 'Product' | 'Service';
    name: string;
    code: string;
    hsn_number: string;
    category: string;
    brand: string;
    unit: string;
    selling_price: string | number;
    purchase_price: string | number;
    discount_type: 'Fixed' | 'Percentage';
    discount_value: number;
    tax: string;
    barcode: string;
    alert_quantity: string | number;
    description: string;
    enable_inventory: boolean;
    stock: number;
}

export interface Product {
    id: string;
    item_type: string;
    name: string;
    code: string;
    mrin?: string;
    hsn_number: string;
    unit: {id: string; name: string;} | null;
    prices: {selling: number; purchase: number;};
    discount: {type: 'Fixed' | 'Percentage'; value: number;} | null;
    tax: {group_id: string; group_name: string; total_rate: number;} | null;
    quantity: number; 
    rate: number;
    amount: number;
}

export interface ProductItem {
    id: string;
    productId?: string;
    name: string;
    unit: string;
    qty: number;
    rate: number;
    mrin?: string;
    discount: number;
    tax: number;
    amount: number;
    taxPercent?:number;
    tax_group_id?: string;
    discount_type?: 'Fixed' | 'Percentage';
    discount_value?: number;
    bom?: string;  // BOM ID
    work_flow_chart?: string;  // Workflow ID
    code?: string;
    hsn_number?: string;
    description?: string | null;
    manufacturing_code?: string | null;
    visual_inspection_paramters?: Array<{
        id: string;
        parameter_check: string;
        specification: string;
        observation: 'ok' | 'no';
        measurement_technique: string;
    }>;
    dimentional_data?: Array<{
        id: string;
        inspection_parameter: string;
        specific_value: string;
        value_type: string;
        tolerence_level: string;
        unit: string;
    }>;

    qtyReceived?: number;
    originalQty?: number;     // Original PO quantity
    receivedQty?: number;     // Already received quantity
    remainingQty?: number;    // Remaining quantity to receive

    currencyId?: string; // Sale order
    currencySymbol?: string; // Sale order
    taxBreakdown?: {
        taxName: string;
        rate: number;
        amount: number;
    }[];
}