export interface QuotationDetail {
    id: string;
    quotationId: string;
    salesPerson: string | null;
    quotationDate: string;
    referenceNo: string | null;
    status: string;
    taxableAmount: number;
    totalDiscount: number;
    vat: number;
    TotalAmount: number;
    items: Item[];
    billFrom: {
        id: string;
        name: string;
        email: string;
        phone: string;
        profileImage: string | null;
        address: string | null;
    };
    billTo: {
        id: string;
        name: string;
        email: string;
        phone: string;
        image: string | null;
        billingAddress: {
            name: string;
            addressLine1: string | null;
            addressLine2: string | null;
            city: string | null;
            state: string | null;
            country: string | null;
            pincode: string | null;
        } | null;
    }
    bank: Bank | null;
    notes: string;
    termsAndCondition: string;
    sign_type: string;
    signature: {
        id?: string;
        name: string;
        image: string | null;
    } | null;
}

interface Item {
    id: string;
    name: string;
    description: string;
    unit: string;
    qty: number;
    rate: number;
    discount: number;
    tax: number;
    tax_group_id: string | null;
    discount_type: string;
    discount_value: number | null;
    amount: number;
    bom: string | null; // BOM ID
    work_flow_chart: string | null; // Workflow ID
    bom_details?: { // Optional full BOM details
        _id: string;
        bom_id: number;
        final_good: string;
        raw_materials: any[];
        createdAt?: string;
        updatedAt?: string;
    } | null;
    work_flow_details?: { // Optional full Workflow details
        _id: string;
        final_good: string;
        product_code: string;
        process_steps: any[];
        createdAt?: string;
        updatedAt?: string;
    } | null;
}
interface Bank {
    id: string;
    accountHoldername: string;
    bankName: string;
    branchName: string;
    accountNumber: string;
    IFSCCode: string;
}