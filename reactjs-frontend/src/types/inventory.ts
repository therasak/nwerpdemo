export interface InventoryData {
    _id: string;
    wip: number;
    productId: string;
    quantity: number;
    productDetails: Product;
    createdAt: string;
}

export interface Grn {
    purchaseId: string;
    purchaseOrderId: string;
    vendorId: string;
    purchaseDate: string;
    dueDate: string;
    grnNumber: string;
}

export interface InventoryLogData {
    _id: string;

    productId: {
        _id: string;
        productId: {
            _id: string;
            name: string;
        };
        quantity: number;
        userId: string;
        isDeleted: boolean;
        createdAt: string;
        updatedAt: string;
    } | string;

    grnId: {
        _id: string;
        purchaseId: string;
        purchaseOrderId: string;
        grnNumber: string;
        grnDate: string;
    };

    availableQty: number;
    initialQty: number;
    quantityLogs: QuantityLog[];

    openingQty?: number;

    createdAt: string;
    updatedAt: string;
}

export interface ProductInventoryLogs {
    date: string;
    referenceNo: string;
    openingStock: number;
    balanceStock: number;
    wipStock: number;
    signType: string;
}

export interface FinalGoodLogData {
    _id: string;

    productId: {
        _id: string;
        productId: {
            _id: string;
        };
        name: string | null;

        quantity: number;
        userId: string;
        isDeleted: boolean;
        createdAt: string;
        updatedAt: string;
    };

    mrin?: {
        _id: string;
        purchaseId: string;
        purchaseOrderId: string;
        mrinNumber: string;
        mrinDate: string;
    };
    invoice?: {
        _id?: string;
        invoiceNumber?: string;
    }

    openingQty: number;
    availableQty: number;

    createdAt: string;
    updatedAt: string;
}

export interface GroupedGrnData {
    grnId: string;
    grnNumber: string;
    grnDate: string;
    logs: InventoryLogData[];
    productId: string;
    availableQty: number;
    initialQty: number;
    quantityLogs: QuantityLog[];
}

export interface InventoryHistoryData {
    inventoryId: string;
    productId: {
        _id: string;
        name: string;
        code: string;
        unitName: string;
    }
    currentQuantity: number;
    history: InventoryHistory[];
}

export interface InventoryHistory {
    _id: string;
    unitId: string;
    unitName: string;
    quantity: number;
    notes: string;
    type: string;
    adjustment: number | null;
    referenceId: string | null;
    referenceType: string | null;
    createdBy?: {
        _id: string;
        email: string;
    }
    createdAt: string;
    updatedAt: string;
}

export interface QuantityLog {
    _id?: string;
    previousQty: number;
    newQty: number;
    changedQty: number;
    note?: string;
    referenceNo?: string;
    timestamp: string;
}

export interface Product {
    _id: string;
    item_type: string;
    name: string;
    code: string;
    selling_price: number;
    purchase_price: number;
    alert_quantity: number;
    product_image: string;
    unit_name: string;
    status: boolean;
    productId: string;
    minimumQty: number;
}