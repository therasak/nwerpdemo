export interface InventoryReportShape {
    _id: string;
    type: string;
    name: string;
    sku: string;
    sellingPrice: number;
    purchasePrice: number;
    alertQuantity: number;
    thumbnail: string;
    unit: string;
    categoryName: string;
    stock: number;
}

export interface LowStockReportShape {
    _id: string;
    type: string;
    name: string;
    sku: string;
    sellingPrice: number;
    purchasePrice: number;
    alertQuantity: number;
    thumbnail: string;
    unit: string;
    categoryName: string;
    stock: number;
}

export interface OutOfStockReportShape {
    _id: string;
    type: string;
    name: string;
    sku: string;
    sellingPrice: number;
    purchasePrice: number;
    alertQuantity: number;
    thumbnail: string;
    unit: string;
    categoryName: string;
    stock: number;
}