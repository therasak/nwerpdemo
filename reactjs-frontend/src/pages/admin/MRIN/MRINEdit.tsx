import type {RootState} from '@store/index';
import React, {useState, useEffect} from 'react'
import {useSelector} from 'react-redux';
import {useNavigate, useParams, useSearchParams} from 'react-router-dom'
import axios from 'axios';
import Constants from '@constants/api';
import {useLocation} from "react-router-dom"
import {ChevronDown, ChevronUp, EyeIcon, Pencil, Trash2Icon} from "lucide-react";
import {toast} from 'react-toastify';
import DeleteConfirmationModal from '@components/admin/DeleteConfirmationModal';
import ConfirmationModal from '@components/admin/ConfirmationModal';
import MRINPrintDocument, {MRINSignatureBlock} from '@components/admin/MRINPrintDocument';
import {hasGoneThroughTdo, useMRINPageFormat, useMRINPrint} from '@hooks/useMRINPrint';
import AsyncSelect from "react-select/async";


// Backend response interfaces
interface Product {
    _id: string;
    name: string;
    partNumber?: string;
    description?: string;
    code?: string;
    unit?: {
        _id: string;
        unit_name: string;
        short_name: string;
    };
    color?: string;
}

interface RawMaterial {
    material_id: Product | string;
    quantity: number;
    supplier?: {
        _id: string;
        name?: string;
        companyName?: string;
        firstName?: string;
        lastName?: string;
    } | string;
    wip?: number;
    issuedQty?: number;
    excessQty?: number;
    requiredQty?: number;
    grnNumbers?: string;
    grnId?: any[];
    grnDetails?: any[];
    issuedDate?: string;
    traceability?: string;
}

interface GrnDetail {
    grnId: string;
    grnNumber: string;
    issuedQty: number;
    traceability?: string;
    _id?: string;
    grnInventoryId?: string;
    breakdownId?: string;
}

interface MaterialItem extends RawMaterial {
    id: string;
    materialDetails?: Product;
    supplierName?: string;
    partNumber?: string;
    partDescription?: string;
    color?: string;
    uom?: string;
    bom: number;
    requiredQty: number;
    bomId?: string;
    wip?: number;
    inventoryqty?: number;
    issuedQty: number;
    excessQty: number;
    grnNo: string;
    issuedDate: string;
    traceability: string;
    grnDetails: GrnDetail[];
    grnIds: string[];
    traceabilityArray: string[];
    isExisting?: boolean;
}

interface Pagination {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

export interface GrnInventory {
    _id: string;
    productId: string;
    grnId: {
        _id: string;
        grnNumber: string;
        grnDate: string;
        traceability?: string;
    };
    openingQty: number;
    issuedQty?: number;
    availableQty: number;
    createdAt: string;
    updatedAt: string;
    traceability: string;
    traceabilityNumber?: string;
    breakdownId?: string;
}

interface MRINPayload {
    mrinNumber?: number;
    saleOrderId: string;
    finalGood: string;
    updatedUser?: string;
    shopOrderQty: number;
    bomId: {
        _id: string;
        bom_id?: number;
    };
    rawMaterials: {
        productId: string;
        grnNumbers: string;
        grnId?: string | string[];
        grnDetails?: {
            grnId: string;
            issuedQty: number;
            breakdownId?: string;
        }[];
        traceability: string;
        excessQty: number;
        issuedQty: number;
        issuedDate: Date;
        requiredQty: number;
        wip?: number;
    }[];
}

interface ProductAvailability {
    materialId: string;
    name: string;
    requiredQty: number;
    availableQty: number;
    shortage: number;
    status: "INSUFFICIENT" | "SUFFICIENT";
}

interface UserOptions {
    updatedById: string;
    firstName: string;
    lastName: string;
}


const MRINEdit: React.FC = () => {
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    const {id} = useParams()
    const location = useLocation()
    const navigate = useNavigate()
    const saleOrderId = location.state?.saleOrderNumber
    const [isAllFieldsValid, _setIsAllFieldsValid] = useState<boolean>(true);
    const [materialItems, setMaterialItems] = useState<MaterialItem[]>([]);
    const {token, user} = useSelector((state: RootState) => state.auth);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [isEditMode, setIsEditMode] = useState<boolean>(false);
    const [_pagination, _setPagination] = useState<Pagination>({
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 1
    });
    const [searchParams, _setSearchParams] = useSearchParams();
    const search = searchParams.get('search') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);
    const [mrinData, setMrinData] = useState<any>(null);
    const [shopOrderQty, setShopOrderQty] = useState<number>(0);
    const [originalShopOrderQty, setOriginalShopOrderQty] = useState<number>(0);
    const [isGrnModelOpen, setIsGrnModelOpen] = useState<boolean>(false)
    const [grnInventoryData, setGrnInventoryData] = useState<GrnInventory[]>([])
    const [requiredQty, setRequiredQty] = useState<number>(0)
    const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(null);
    const [totalAvailableQty, setTotalAvailableQty] = useState<number>(0)
    const [productAvailability, setProductAvailability] = useState<ProductAvailability[]>([]);
    const [mrinList, setMrinList] = useState<any>([])
    const [open, setOpen] = useState(false);
    const [isManuallyUpdated, setIsManuallyUpdated] = useState<boolean>(false);
    const pageFormat = useMRINPageFormat();
    const [mrinPendingNumber, setMrinPendingNumber] = useState<number>(0);
    const [grnRequiredQty, setGrnRequiredQty] = useState<number>(0);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
    const [isDeleting, setIsDeleting] = useState<boolean>(false);
    const [deletingMrinId, setDeletingMrinId] = useState<string | null>(null);
    const [_isSaving, _setIsSaving] = useState(false);
    const [showConfirmModal, setShowConfirmModal] = useState(false);
    const [insufficientItems, setInsufficientItems] = useState<MaterialItem[]>([]);
    const [selectedUser, setSelectedUser] = useState<UserOptions | null>(null);


    const {printRef, handlePrint} = useMRINPrint();

    const isView = location.state?.isView === true;
    const showTdo = hasGoneThroughTdo(mrinData);


    const fetchSaleOrders = async () => {
        try {
            setIsLoading(true);
            setIsManuallyUpdated(false);

            const response = await axios.post(
                `${Constants.GET_DATA_CREATE_MRIN}/${id}`,
                {saleOrderId},
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                        "Content-Type": "application/json"
                    }
                }
            );

            console.log("BF", response?.data)
            const data = response?.data?.data;


            setMrinData(data);
            setMrinList(response?.data?.mrinList || []);
            setIsEditMode(response?.data?.isEdit || false);
            setMrinPendingNumber((response?.data?.countMRIN))
            if (response?.data?.isEdit) {
                setShopOrderQty(data?.shopOrderQty || 0);
                setOriginalShopOrderQty(data?.saleOrder_details?.remainingQty || 0);
            } else {
                setShopOrderQty(data?.saleOrder_details?.remainingQty || 0);
                setOriginalShopOrderQty(data?.saleOrder_details?.remainingQty || 0);
            }

        } catch (error) {
            console.error("Error fetching MRIN data:", error);
        } finally {
            setIsLoading(false);
            setOpen(false)
        }
    };


    // Default the user to whoever raised this MRIN, else the logged-in user
    const raisedBy = mrinData?.updatedUsers?.raisedBy;
    useEffect(() => {
        const defaultUser = raisedBy?._id ? raisedBy : user;
        if (!defaultUser) return;
        setSelectedUser({
            updatedById: defaultUser._id || defaultUser.id,
            firstName: defaultUser.firstName || '',
            lastName: defaultUser.lastName || '',
        });
    }, [user, id, raisedBy?._id]);

    const loadUserOptions = async (inputValue: string): Promise<UserOptions[]> => {
        if (!inputValue) return [];

        try {
            const response = await axios.get(`${Constants.GET_RECENT_USERS_WITH_SEARCH_URL}`, {
                params: {search: inputValue, limit: 100, page: 1},
                headers: {'Authorization': `Bearer ${token}`}
            });

            return response.data.data.map((u: any) => ({
                updatedById: u.userId,
                firstName: u.firstName,
                lastName: u.lastName
            }));
        } catch (error) {
            console.error("Error fetching Users:", error);
            return [];
        }
    };

    // Handle user selection change
    const handleUserChange = (selectedOption: UserOptions | null) => {
        setSelectedUser(selectedOption);
    };


    // Check Product availability
    const checkProductAvailability = async (pId: string, required: number) => {
        try {
            const productId = {
                id: pId,
                qty: required
            };
            const response = await axios.post(
                `${Constants.CHECK_PRODUCT_AVAILABILITY_URL}`,
                {productId},
                {
                    headers: {Authorization: `Bearer ${token}`}
                }
            );
            setProductAvailability(response.data.materials);

        } catch (error) {
            console.error('Error checking product availability:', error);
        }
    };

    const handleMakePurchaseOrder = () => {
        const filteredMaterials = productAvailability.filter(
            item => item.shortage > 0
        );
        sessionStorage.setItem(
            "insufficientMaterials",
            JSON.stringify(filteredMaterials)
        );
        window.open("/admin/purchase-orders/new", "_blank");
    };


    // Process BOM data and calculate required quantities
    useEffect(() => {
        if (!mrinData?.raw_materials || !shopOrderQty) return;
        if (isManuallyUpdated) return;

        const processedItems: MaterialItem[] = mrinData.raw_materials.map((material: any, index: number) => {
            const materialDetails = material.material_id;
            const supplierDetails = material.supplier;
            const materialId = typeof materialDetails === 'object'
                ? materialDetails?._id
                : materialDetails;
            const hasExistingData = material.issuedQty > 0 || (material.grnDetails && material.grnDetails.length > 0);
            const grnDetails = material.grnDetails || [];
            const grnIds = grnDetails.map((d: any) => d.grnId?._id || d.grnId).filter(Boolean);
            const grnNumbers = grnDetails.map((d: any) => d.grnId?.grnNumber || '').filter(Boolean).join(', ');
            const traceabilityArray = grnDetails.map((d: any) => d.grnId?.traceability || '').filter(Boolean);
            const traceability = traceabilityArray.join(', ');

            // Calculate required quantity and ensure all values are positive
            const requiredQty = parseFloat((Math.floor(Math.max(0, material.requiredQty || ((material.quantity || 0) * shopOrderQty)) * 1000) / 1000).toFixed(3));
            const wip = Math.max(0, material.wip || 0);
            const issuedQty = Math.max(0, material.issuedQty || 0);
            const inventoryqty = Math.max(0, material.inventoryqty || 0);

            // NEW LOGIC: Calculate excessQty based on requiredQty vs wip
            let excessQty = 0;

            if (requiredQty < wip) {
                excessQty = parseFloat(((wip - requiredQty) + issuedQty).toFixed(4));  // ✅
            } else {
                const remainingRequired = requiredQty - wip;
                excessQty = parseFloat((Math.max(0, issuedQty - remainingRequired)).toFixed(4));  // ✅
            }

            return {
                id: materialId || `${index}`,
                material_id: material.material_id,
                quantity: material.quantity || 0,
                supplier: material.supplier,
                materialDetails: typeof materialDetails === 'object' ? materialDetails : undefined,
                supplierName: supplierDetails?.companyName ||
                    supplierDetails?.firstName ||
                    supplierDetails?.name ||
                    "Unknown",
                partNumber: typeof materialDetails === 'object'
                    ? (materialDetails?.partNumber || materialDetails?.code || "-")
                    : "-",
                partDescription: typeof materialDetails === 'object'
                    ? (materialDetails?.description || materialDetails?.name || "-")
                    : "-",
                color: typeof materialDetails === 'object' ? (materialDetails?.color || "-") : "-",
                uom: typeof materialDetails === 'object'
                    ? (materialDetails?.unit?.short_name || materialDetails?.unit || "Nos")
                    : "Nos",
                bom: material.quantity || 0,
                bomId: material.bom_id || mrinData?.bom_id,
                requiredQty: requiredQty,
                wip: wip,
                inventoryqty: inventoryqty,
                issuedQty: issuedQty,
                excessQty: excessQty,
                grnNo: material.grnNumbers || grnNumbers,
                issuedDate: material.issuedDate ? material.issuedDate.split('T')[0] : '',
                traceability: material.traceability || traceability,
                grnDetails: grnDetails,
                grnIds: material.grnId || grnIds,
                traceabilityArray: traceabilityArray,
                isExisting: hasExistingData
            };
        });

        setMaterialItems(processedItems);

        setTimeout(() => {
            setIsManuallyUpdated(false);
        }, 100);

        // Remove this line: handleConfirmGrnSelection();
    }, [mrinData, shopOrderQty]); // Remove the trailing comma

    // Handle shop order quantity change
    const handleShopOrderQtyChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        let value = Number(e.target.value) || 0;

        let maxQty = 0;

        if (isEditMode) {
            maxQty = originalShopOrderQty;
        } else {
            maxQty = mrinData?.saleOrder_details?.remainingQty || 0;
        }

        if (value > maxQty) {
            value = maxQty;
        }

        if (value < 0) {
            value = 0;
        }
        setShopOrderQty(value);

        // Update required quantities with new logic
        setMaterialItems(prevItems => {
            const updatedItems = prevItems.map(item => {
                const newRequiredQty = parseFloat((Math.floor(Math.max(0, (item.bom || 0) * value) * 1000) / 1000).toFixed(3));

                // NEW LOGIC: Calculate excess based on requiredQty vs wip
                let newExcessQty = 0;

                if (newRequiredQty < (item.wip || 0)) {
                    newExcessQty = parseFloat((((item.wip || 0) - newRequiredQty) + (item.issuedQty || 0)).toFixed(4));
                } else {
                    const remainingRequired = newRequiredQty - (item.wip || 0);
                    newExcessQty = parseFloat((Math.max(0, (item.issuedQty || 0) - remainingRequired)).toFixed(4));
                }

                return {
                    ...item,
                    requiredQty: newRequiredQty,
                    excessQty: newExcessQty
                };
            });

            return updatedItems;
        });

        // Set flag to prevent overwriting by useEffect
        setIsManuallyUpdated(true);
    };


    // Handle material item input changes
    const handleInputChange = (id: string, field: keyof MaterialItem, value: string | number) => {
        setMaterialItems(prevItems =>
            prevItems.map(item => {
                if (item.id === id) {
                    // Create updated item with the new value
                    const updatedItem = {...item, [field]: value};

                    // Ensure all values are positive
                    updatedItem.requiredQty = parseFloat((Math.floor(Math.max(0, updatedItem.requiredQty) * 1000) / 1000).toFixed(3));
                    updatedItem.wip = Math.max(0, updatedItem.wip || 0);
                    updatedItem.issuedQty = Math.max(0, updatedItem.issuedQty || 0);

                    if (updatedItem.requiredQty < updatedItem.wip) {
                        updatedItem.excessQty = parseFloat(((updatedItem.wip - updatedItem.requiredQty) + updatedItem.issuedQty).toFixed(4));
                    } else {
                        const remainingRequired = updatedItem.requiredQty - updatedItem.wip;
                        updatedItem.excessQty = parseFloat((Math.max(0, updatedItem.issuedQty - remainingRequired)).toFixed(4));
                    }
                    return updatedItem;
                }
                return item;
            })
        );

        // Set flag to prevent overwriting by useEffect
        setIsManuallyUpdated(true);
    };



    // Handle Get Inventory Log data with Grn Data 
    const handleGetInventoryLog = async (materialItem: MaterialItem) => {
        setSelectedMaterialId(materialItem.id);
        setRequiredQty(materialItem.requiredQty);
        setIsGrnModelOpen(true);
        setGrnRequiredQty(Number(materialItem?.requiredQty || 0) - Number(materialItem?.wip || 0));



        try {
            const response = await axios.get(
                `${Constants.GET_INVENTORYLOG_WITH_GRN}/${materialItem.id}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                        "Content-Type": "application/json"
                    }
                }
            );


            // Create a map of existing GRN details keyed by the inventory _id
            const existingGrnMap = new Map();
            materialItem.grnDetails?.forEach(detail => {
                // Find the inventory record that matches this detail
                // You need to store the inventory _id when saving
                if (detail.grnInventoryId) {
                    existingGrnMap.set(detail.grnInventoryId, detail.issuedQty || 0);
                }
            });
            const dataWithIssued = (response?.data?.data || []).map((item: GrnInventory) => ({
                ...item,
                // Use the inventory _id as the key to get the issued quantity
                issuedQty: existingGrnMap.get(item._id) || 0
            }));

            setGrnInventoryData(dataWithIssued);
        } catch (err) {
            console.error("Error while getting Inventory Log");
        }
    };


    const handleGrnInputChange = (index: number, value: number) => {
        setGrnInventoryData((prev) =>
            prev.map((item, i) => {
                if (i === index) {
                    // Ensure issued quantity doesn't exceed available
                    const issued = Math.min(
                        Math.max(0, value || 0),
                        item.availableQty
                    );
                    return {
                        ...item,
                        issuedQty: issued,
                    };
                }
                return item;
            })
        );
    };

    const handleConfirmGrnSelection = () => {
        if (!selectedMaterialId) return;

        // Filter GRNs with issued quantity > 0
        const selectedGrns = grnInventoryData.filter(item => (item.issuedQty || 0) > 0);

        // Calculate total issued quantity from selected GRNs
        const totalIssuedQty = selectedGrns.reduce((sum, item) => {
            return sum + (item.issuedQty || 0);
        }, 0);

        // Create GRN details string (comma-separated GRN numbers)
        const grnNumbersString = selectedGrns
            .map(item => item.grnId?.grnNumber)
            .filter(Boolean)
            .join(', ');

        // Extract traceability from grnId.traceability
        const traceabilityString = selectedGrns
            .map(item => item?.traceability || "")
            .filter(Boolean)
            .join(', ');

        // Store GRN IDs for backend
        const grnIdsArray = selectedGrns
            .map(item => item.grnId?._id)
            .filter(Boolean);

        // Store detailed GRN information with the inventory _id as the unique identifier
        const grnDetailsArray = selectedGrns.map(item => ({
            grnId: item.grnId?._id,
            grnNumber: item.grnId?.grnNumber,
            traceability: item.grnId?.traceability || '',
            issuedQty: item.issuedQty || 0,
            grnInventoryId: item._id, // Store the inventory _id as the unique identifier
            breakdownId: item.breakdownId,
        }));


        // Update the material item with the total issued quantity and details
        setMaterialItems(prevItems =>
            prevItems.map(item => {
                if (item.id === selectedMaterialId) {
                    // NEW LOGIC: Calculate excess based on requiredQty vs wip
                    let excessQty = 0;

                    if (item.requiredQty < (item.wip || 0)) {
                        excessQty = parseFloat((((item.wip || 0) - item.requiredQty) + totalIssuedQty).toFixed(4));
                    } else {
                        const remainingRequired = item.requiredQty - (item.wip || 0);
                        excessQty = parseFloat((Math.max(0, totalIssuedQty - remainingRequired)).toFixed(4));
                    }

                    return {
                        ...item,
                        issuedQty: totalIssuedQty,
                        excessQty: excessQty,
                        grnNo: grnNumbersString,
                        grnIds: grnIdsArray,
                        grnDetails: grnDetailsArray,
                        traceability: traceabilityString,
                        issuedDate: new Date().toISOString().split('T')[0] // Set current date
                    };
                }
                return item;
            })
        );

        // Set flag to prevent overwriting by useEffect
        setIsManuallyUpdated(true);

        // Close modal and reset states
        setIsGrnModelOpen(false);
        setSelectedMaterialId(null);
        setGrnInventoryData([]);
    };
    // Generate MRIN handler

    const handlePrintFunction = () => {
        handlePrint()
    }

    const handleGenerateMRIN = async () => {
        // Helper function to safely get ID from material_id

        if (isView) {
            return handlePrintFunction();
        }

        const getProductId = (materialId: any): string => {
            if (typeof materialId === 'string') {
                return materialId;
            } else if (materialId && typeof materialId === 'object') {
                return materialId._id || '';
            }
            return '';
        };

        // Get BOM object from mrinData
        const bomObject = mrinData?.bom_id ? {
            _id: typeof mrinData.bom_id === 'string' ? mrinData.bom_id : mrinData.bom_id._id,
            bom_id: mrinData.bom_id_details?.bom_id || 1
        } : {
            _id: mrinData?._id || '',
            bom_id: 1
        };


        // Prepare the payload for backend
        const mrinPayload: MRINPayload = {
            saleOrderId: saleOrderId || mrinData?.saleOrder_details?.saleOrderId,
            finalGood: mrinData?.final_good?._id,
            shopOrderQty: shopOrderQty,
            bomId: bomObject,
            updatedUser: selectedUser?.updatedById || user?._id || user?.id,
            rawMaterials: materialItems.map(item => {
                // Format grnDetails to match backend schema
                const grnDetails = item.grnDetails?.map(detail => {
                    return {
                        grnId: detail.grnId,
                        issuedQty: detail.issuedQty,
                        breakdownId: detail.breakdownId
                    }
                }) || [];

                return {
                    productId: getProductId(item.material_id),
                    grnNumbers: item.grnNo || '',
                    grnId: item.grnIds || grnDetails.map(d => d.grnId),
                    grnDetails: grnDetails,
                    traceability: item.traceability || '',
                    excessQty: item.excessQty || 0,
                    issuedQty: item.issuedQty || 0,
                    issuedDate: item.issuedDate ? new Date(item.issuedDate) : new Date(),
                    requiredQty: item.requiredQty,
                    wip: item.wip || 0,
                };
            })
        };

        // For existing MRIN (editing), include the mrinNumber and ID
        if (isEditMode && id) {
            mrinPayload.mrinNumber = mrinData?.mrinNumber;
        }

        try {
            setIsLoading(true);
            const url = isEditMode
                ? `${Constants.UPDATE_MRIN}/${id}` // You'll need this endpoint
                : Constants.CREATE_MRIN_NUMBER;

            await axios.post(url, mrinPayload, {
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });

            toast.success(isEditMode ? 'MRIN updated successfully!' : 'MRIN created successfully!')
            navigate('/admin/mrin-list'); // Navigate back to list
        } catch (err) {
            console.error('Error saving MRIN:', err);
            alert(`Error ${isEditMode ? 'updating' : 'creating'} MRIN`);
        } finally {
            setIsLoading(false);
        }
    };

    const totalQty = grnInventoryData.reduce(
        (sum, item) => sum + (item.availableQty || 0),
        0
    );

    useEffect(() => {
        setTotalAvailableQty(totalQty);
    }, [grnInventoryData]);


    const handleDeleteMRIN = (id: string) => {
        setDeletingMrinId(id);
        setIsDeleteModalOpen(true);
    };

    const confirmDelete = async () => {
        if (!deletingMrinId) return;
        try {
            setIsDeleting(true);
            await axios.delete(
                `${Constants.DELETE_MRIN}/${deletingMrinId}`,
                {
                    headers: {Authorization: `Bearer ${token}`}
                }
            );
            toast.success('MRIN deleted successfully!');
            setIsDeleteModalOpen(false);
            setDeletingMrinId(null);
            fetchSaleOrders(); // refresh list instead of navigate
        } catch (err) {
            console.error('Error deleting MRIN:', err);
            toast.error('Error deleting MRIN');
        } finally {
            setIsDeleting(false);
        }
    };


    useEffect(() => {
        fetchSaleOrders();
    }, [search, limit, page, saleOrderId, id]);

    console.log("MRIN", mrinData);



    const inputClass = "w-full h-8 px-2 text-xs text-gray-800 bg-gray-50 border border-gray-300 rounded-sm outline-none focus:border-blue-500 ";

    return (
        <div className="p-4">
            {/* Loading State */}
            {isLoading && (
                <div className="fixed inset-0 bg-black/20 flex items-center justify-center z-50">
                    <div className="bg-white p-4 rounded-lg shadow-lg">Loading...</div>
                </div>
            )}

            {/* Accordion Section */}
            <div className="border rounded-md mb-4">
                <div
                    className="flex items-center justify-between px-4 py-2 rounded-md bg-blue-50 cursor-pointer"
                    onClick={() => setOpen(!open)}
                >
                    <span className="text-sm font-semibold text-blue-700">
                        MRIN History {mrinList.length > 0 && `(${mrinList.length})`}
                    </span>
                    {open ? (
                        <ChevronUp className="w-4 h-4 text-blue-700" />
                    ) : (
                        <ChevronDown className="w-4 h-4 text-blue-700" />
                    )}
                </div>
                {open && (
                    <div className="overflow-x-auto border-t border-gray-100">
                        {/* Header */}
                        <div className="grid grid-cols-6 px-4 py-2.5 bg-gray-50 border-b border-gray-200">
                            {["Sale Order No", "MRIN No", "Product Name", "Product Code", "Shop Qty", "Actions"].map((col, i) => (
                                <div
                                    key={col}
                                    className={`text-[10px] font-bold uppercase tracking-widest text-gray-400 ${i >= 4 ? "text-center" : ""
                                        }`}
                                >
                                    {col}
                                </div>
                            ))}
                        </div>

                        {/* Rows */}
                        {mrinList && mrinList.length > 0 ? (
                            <div className="divide-y divide-gray-100">
                                {mrinList.map((item: any) => (
                                    <div
                                        key={item._id}
                                        className="grid grid-cols-6 items-center px-4 py-3 text-xs text-gray-700 hover:bg-blue-50/40 transition-colors duration-150 group"
                                    >
                                        {/* Sale Order No */}
                                        <div className="font-medium text-gray-900">
                                            {item.saleOrderId?.saleOrderNumber
                                                ? <span className="font-mono">{item.saleOrderId.saleOrderNumber}</span>
                                                : <span className="text-gray-300">—</span>
                                            }
                                        </div>

                                        {/* MRIN No */}
                                        <div>
                                            <span className="font-mono bg-gray-100 group-hover:bg-white text-gray-700 px-1.5 py-0.5 rounded text-[11px] transition-colors">
                                                {item.mrinNumber}
                                            </span>
                                        </div>

                                        {/* Product Name */}
                                        <div className="text-gray-800 font-medium truncate pr-2">
                                            {item.finalGood?.name || <span className="text-gray-300">—</span>}
                                        </div>

                                        {/* Product Code */}
                                        <div>
                                            {item.finalGood?.code
                                                ? <span className="font-mono text-[11px] text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
                                                    {item.finalGood.code}
                                                </span>
                                                : <span className="text-gray-300">—</span>
                                            }
                                        </div>

                                        {/* Shop Qty */}
                                        <div className="text-center">
                                            <span className="inline-flex items-center justify-center min-w-8 px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 font-semibold text-[11px]">
                                                {item.shopOrderQty}
                                            </span>
                                        </div>

                                        {/* Actions */}
                                        <div className="flex items-center justify-center gap-2">
                                            {/* View */}
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    navigate(`/admin/mrin-list/edit/${item._id}`, {
                                                        state: {isView: true},
                                                    });
                                                }}
                                                className="flex items-center gap-1 px-2 py-1 rounded text-blue-600 hover:bg-blue-100 transition-colors text-[11px] font-medium"
                                                title="View"
                                            >
                                                <EyeIcon className="w-3.5 h-3.5" />
                                                <span className="hidden sm:inline">View</span>
                                            </button>

                                            {/* Edit — only if not eligible for route card */}
                                            {!item.isElligibleRouteCard && (
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        navigate(`/admin/mrin-list/edit/${item._id}`);
                                                    }}
                                                    className="flex items-center gap-1 px-2 py-1 rounded text-amber-600 hover:bg-amber-50 transition-colors text-[11px] font-medium"
                                                    title="Edit"
                                                >
                                                    <Pencil className="w-3.5 h-3.5" />
                                                    <span className="hidden sm:inline">Edit</span>
                                                </button>
                                            )}
                                            {!item.isElligibleRouteCard && (
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleDeleteMRIN(item._id);
                                                    }}
                                                    className="flex items-center gap-1 px-2 py-1 rounded text-amber-600 hover:bg-amber-50 transition-colors text-[11px] font-medium"
                                                    title="delete"
                                                >
                                                    <Trash2Icon className="w-3.5 h-3.5" />
                                                    <span className="hidden sm:inline">Delete</span>
                                                </button>
                                            )}

                                            {/* Route card badge when locked */}
                                            {item.isElligibleRouteCard && (
                                                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 text-[10px] font-semibold tracking-wide border border-emerald-200">
                                                    Route Card
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center py-10 text-gray-400">
                                <svg className="w-8 h-8 mb-2 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                                        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414A1 1 0 0119 9.414V19a2 2 0 01-2 2z" />
                                </svg>
                                <p className="text-xs font-medium">No MRIN history found</p>
                            </div>
                        )}
                    </div>
                )}
            </div>
            <div>
                {/* Header section */}
                <div className="w-full h-max border grid grid-cols-[15%_40%_15%_30%]">
                    <div className="flex justify-center items-center p-2">
                        <img src={systemSettings?.company?.siteLogo} alt="company logo" className="w-50 h-25 object-contain" />
                    </div>
                    <div className="border-l text-center border-r grid grid-cols-1 grid-rows-2">
                        <div className="border-b flex justify-center items-center font-bold text-center">
                            <span>MATERIAL REQUEST / ISSUE NOTE</span>
                        </div>
                        <div className="flex justify-center items-center"></div>
                    </div>
                    <div className="border-r grid grid-rows-7">
                        <div className="border-b text-[10px] px-0.5">CUSTOMER NAME</div>
                        <div className="border-b text-[10px] px-0.5">INTERNAL PART NO</div>
                        <div className="border-b text-[10px] px-0.5">PART DESCRIPTION</div>
                        <div className="border-b text-[10px] px-0.5">SHOP ORDER NO & DATE</div>
                        <div className="border-b text-[10px] px-0.5">SHOP ORDER QTY</div>
                        <div className="border-b text-[10px] px-0.5">CUSTOMER PO NO</div>
                        <div className="text-[10px] px-0.5">CUSTOMER PO QTY</div>
                    </div>
                    <div className="grid grid-rows-7">
                        <div className="border-b text-[10px] px-0.5 ">
                            {/* <p>{mrinData?.customer?.name || 'C7-LA'}</p> */}
                            <p>{mrinData?.customer?.code}</p>
                        </div>
                        <div className="border-b text-[10px] px-0.5">
                            {mrinData?.final_good?.code || 'Text Here'}
                        </div>
                        <div className="border-b text-[10px] px-0.5">
                            {mrinData?.final_good?.description || 'Text Here'}
                        </div>
                        <div className="border-b text-[10px] px-0.5">{mrinData?.mrinNumber || '-'}</div>
                        <div className="">
                            {isView ? <>
                                <div className="border-b text-[10px] px-0.5">
                                    {shopOrderQty}
                                </div>
                            </> : <input
                                type="number"
                                className="w-full   h-7 text-[10px] text-gray-800 bg-gray-50 border border-gray-300 outline-none focus:border-blue-500"
                                value={shopOrderQty}
                                disabled={isView}
                                onChange={handleShopOrderQtyChange}
                                onWheel={(e) => e.currentTarget.blur()}
                            />}
                        </div>
                        <div className="border-b text-[10px] px-0.5 ">{mrinData?.saleOrder_details?.poNumber}</div>
                        <div className="text-[10px] px-0.5 ">{mrinData?.saleOrder_details?.product?.qty}</div>
                    </div>
                </div>

                {/* Table Header Section - Converted to proper table */}
                <table className="w-full border-collapse border text-sm">
                    <thead>
                        <tr className="bg-gray-50">
                            <th className="border p-2 text-xs font-medium text-left">INTERNAL PART NUMBER</th>
                            <th className="border p-2 text-xs font-medium text-left">PART DESCRIPTION</th>
                            <th className="border p-2 text-xs font-medium text-left">COLOR</th>
                            <th className="border p-2 text-xs font-medium text-left">UOM</th>
                            <th className="border p-2 text-xs font-medium text-left">BOM</th>
                            <th className="border p-2 text-xs font-medium text-left">REQUIRED QTY</th>
                            <th className="border p-2 text-xs font-medium text-left">WIP STOCK</th>
                            {isEditMode && (
                                <th className="border p-2 text-xs font-medium text-left">ISSUED QTY</th>
                            )}
                            <th className="border p-2 text-xs font-medium text-left">EXCESS QTY</th>
                            {isEditMode && (
                                <th className="border p-2 text-xs font-medium text-left">GRN No/PGRN No</th>
                            )}
                            {isEditMode && (
                                <th className="border p-2 text-xs font-medium text-left">ISSUED DATE</th>
                            )}
                            {isEditMode && (
                                <th className="border p-2 text-xs font-medium text-left">LOT TRACEABILITY</th>
                            )}
                            {isEditMode && <th className="border p-2 text-xs font-medium text-left">PROCEED</th>}
                        </tr>
                    </thead>

                    {/* Table Data rows */}
                    <tbody>
                        {materialItems.map((item) => (
                            <tr key={item.id} className="hover:bg-gray-50">
                                <td className="border p-2 text-xs truncate max-w-37.5" title={item.partNumber}>
                                    {item.partNumber}
                                </td>
                                <td className="border p-2 text-xs wrap-break-words max-w-37.5 trace-cell" title={item.partDescription}>
                                    {item.partDescription}
                                </td>
                                <td className="border p-2 text-xs truncate max-w-25" title={item.color}>
                                    {item.color}
                                </td>
                                <td className="border p-2 text-xs">{item.uom}</td>
                                <td className="border p-2 text-xs">{item.bom}</td>

                                {/* Required Qty */}
                                <td className="border p-2 text-xs text-center">
                                    {item.requiredQty}
                                </td>

                                {/* WIP */}
                                <td className="border p-2 text-xs text-center">
                                    {item.wip}
                                </td>

                                {/* Issued Qty */}
                                {isEditMode && (
                                    <td className="border p-2 text-xs text-center">
                                        {item.issuedQty || 0}
                                    </td>
                                )}

                                {/* Excess Qty */}
                                <td className={`border p-2 text-xs text-center ${(item.excessQty || 0) > 0 ? 'font-semibold text-orange-600' : ''}`}>
                                    {item.excessQty != null ? item.excessQty.toFixed(4) : '0.0000'}
                                </td>

                                {/* GRN No */}

                                {isEditMode && (
                                    <td className={`border p-2 text-xs text-center ${(item.excessQty || 0) > 0 ? 'font-semibold text-orange-600' : ''}`}>
                                        {item.grnNo ?? 0}
                                    </td>
                                )}

                                {/* Issued Date */}
                                {isEditMode && (<td className="border p-1">
                                    <input
                                        type="date"
                                        className={`${inputClass} w-full`}
                                        value={item.issuedDate || ''}
                                        onChange={(e) => handleInputChange(item.id, 'issuedDate', e.target.value)}
                                    />
                                </td>)}

                                {/* Traceability */}
                                {isEditMode && (<td className="border p-2 text-xs trace-cell wrap-break-words">
                                    {item.traceabilityArray?.length ? (
                                        <div
                                            className="whitespace-pre-wrap wrap-break-words"
                                            title={item.traceabilityArray?.join('\n')}
                                        >
                                            {item.traceabilityArray.join(', ')}
                                        </div>
                                    ) : (
                                        <span>{item.traceability || ''}</span>
                                    )}
                                </td>)}

                                {isEditMode && (
                                    <td className="border p-1">
                                        <button
                                            className="w-full h-full bg-green-400 hover:bg-green-500 text-white rounded text-xs py-1 px-2 transition-colors whitespace-nowrap no-print"
                                            onClick={() => {
                                                handleGetInventoryLog(item);
                                                checkProductAvailability(item.id, item.requiredQty);
                                            }}
                                        >
                                            Check
                                        </button>
                                    </td>
                                )}
                            </tr>
                        ))}
                    </tbody>
                </table>


                {isView && (
                    <MRINSignatureBlock updatedUsers={mrinData?.updatedUsers} showTdo={showTdo} />
                )}

                <div className="border-b border-t border-x text-[10px] font-bold">
                    <p className="pl-2 py-0.5">
                        FORMAT NUMBER: {pageFormat?.formatNo} dt:{" "}
                        {pageFormat?.formatDate
                            ? new Date(pageFormat.formatDate).toLocaleDateString("en-GB")
                            : ""}
                    </p>
                </div>

                {/* Print styles directly in component */}
                <style type="text/css">{`
    @media print {
      input {
        border: none !important;
        background: transparent !important;
        padding: 2px !important;
      }
      
      input[type="number"]::-webkit-inner-spin-button,
      input[type="number"]::-webkit-outer-spin-button {
        -webkit-appearance: none;
        margin: 0;
      }
      
      input[type="number"] {
        -moz-appearance: textfield;
      }
      
      button {
        display: none !important;
      }
      
      .border, .border-r, .border-l, .border-b, .border-t {
        border-color: black !important;
      }
      
      table {
        page-break-inside: auto;
      }
      
      tr {
        page-break-inside: avoid;
        page-break-after: auto;
      }
      
      thead {
        display: table-header-group;
      }
    }
  `}</style>
            </div>

            {/* Printable MRIN (hidden on screen) */}
            <div className="hidden">
                <MRINPrintDocument
                    ref={printRef}
                    header={{
                        customerCode: mrinData?.customer?.code,
                        partNumber: mrinData?.final_good?.code,
                        partDescription: mrinData?.final_good?.description,
                        mrinNumber: mrinData?.mrinNumber,
                        shopOrderQty,
                        poNumber: mrinData?.saleOrder_details?.poNumber,
                        poQty: mrinData?.saleOrder_details?.product?.qty,
                    }}
                    items={materialItems}
                    updatedUsers={mrinData?.updatedUsers}
                    showTdo={showTdo}
                    pageFormat={pageFormat}
                />
            </div>

            {/* GRN Selection Modal */}
            {isGrnModelOpen && (
                <>
                    <div
                        className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
                        onClick={() => setIsGrnModelOpen(false)}
                    />
                    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
                        <div
                            className="w-full max-w-lg bg-white rounded-xl shadow-2xl"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="flex items-center justify-between px-5 py-4 border-b">
                                <div>
                                    <h2 className="text-lg font-semibold text-gray-700">
                                        GRN Selection
                                    </h2>
                                    <p className="text-xs text-gray-400">
                                        Select GRN and enter issue quantity
                                    </p>
                                    <p className="text-xs text-black">
                                        Required Quantity - {grnRequiredQty}
                                    </p>
                                </div>
                                <button
                                    onClick={() => setIsGrnModelOpen(false)}
                                    className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-500"
                                >
                                    ✕
                                </button>
                            </div>

                            <div className="px-5 py-4 max-h-[55vh] overflow-y-auto">
                                <div className="sticky top-0 z-10 grid grid-cols-4 bg-gray-100 text-xs font-semibold text-gray-600 border rounded-t">
                                    <div className="p-2 border-r text-center">GRN No</div>
                                    <div className="p-2 border-r text-center">GRN Date</div>
                                    <div className="p-2 border-r text-center">Available</div>
                                    <div className="p-2 text-center">Issue Qty</div>
                                </div>

                                {grnInventoryData?.map((item, index) => {
                                    const prev = index > 0 ? grnInventoryData[index - 1] : null;
                                    const isReadOnly = index !== 0 && (!prev?.issuedQty || prev?.issuedQty < prev?.availableQty);

                                    return (
                                        <div
                                            key={item._id}
                                            className="grid grid-cols-4 text-xs border border-t-0 hover:bg-blue-50 transition"
                                        >
                                            <div className="p-2 border-r text-center font-medium">
                                                {item.grnId?.grnNumber}
                                            </div>
                                            <div className="p-2 border-r text-center">
                                                {new Date(item?.grnId?.grnDate).toLocaleDateString()}
                                            </div>
                                            <div className="p-2 border-r text-center font-semibold text-green-600">
                                                {item.availableQty}
                                            </div>
                                            <div className="p-1">
                                                <input
                                                    type="number"
                                                    min={0}
                                                    max={item?.availableQty}
                                                    readOnly={isReadOnly}
                                                    disabled={isReadOnly}
                                                    value={item?.issuedQty ?? ""}
                                                    placeholder="0"
                                                    onChange={(e) =>
                                                        handleGrnInputChange(index, Number(e.target.value))
                                                    }
                                                    className={`w-full h-8 px-2 text-xs text-center border rounded-md outline-none ${isReadOnly
                                                        ? "bg-gray-100 cursor-not-allowed text-gray-400"
                                                        : "focus:ring-1 focus:ring-blue-500"
                                                        }`}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}

                                {(!grnInventoryData || grnInventoryData.length === 0) && (
                                    <div className="text-center py-6 text-sm text-gray-400">
                                        No GRN records found
                                    </div>
                                )}

                            </div>

                            <div className="flex justify-end gap-3 px-5 py-4 border-t bg-gray-50 rounded-b-xl">
                                <button
                                    onClick={() => {
                                        setIsGrnModelOpen(false);
                                        setSelectedMaterialId(null);
                                        setGrnInventoryData([]);
                                    }}
                                    className="px-4 py-2 text-sm border rounded-md text-gray-600 hover:bg-gray-100"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleConfirmGrnSelection}
                                    disabled={totalAvailableQty < requiredQty}
                                    className={`px-4 py-2 text-sm rounded-md text-white ${totalAvailableQty < requiredQty
                                        ? "bg-gray-400 cursor-not-allowed"
                                        : "bg-blue-600 cursor-pointer hover:bg-blue-700"
                                        }`}
                                >
                                    Confirm
                                </button>

                                {totalAvailableQty < requiredQty && (
                                    <button
                                        onClick={handleMakePurchaseOrder}
                                        className="px-4 py-2 text-sm rounded-md text-white bg-blue-600 cursor-pointer hover:bg-blue-700"
                                    >
                                        Purchase
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </>
            )}

            {!isEditMode && mrinPendingNumber >= 3 && (
                <p className="text-red-500 text-sm mt-1 animate-pulse">
                    You have 3 pending MRINs. Please resolve them before generating a new one.
                </p>
            )}

            {!isView && (
                <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                        User
                    </label>
                    <AsyncSelect
                        cacheOptions
                        loadOptions={loadUserOptions}
                        defaultOptions
                        value={selectedUser}
                        onChange={handleUserChange}
                        placeholder="Search and select user..."
                        isClearable
                        noOptionsMessage={({inputValue}) =>
                            inputValue ? "No users found" : "Type to search users"
                        }
                        getOptionLabel={(option) => `${option.firstName} ${option.lastName}`}
                        getOptionValue={(option) => option.updatedById}
                        className="react-select-container w-sm"
                        classNamePrefix="react-select"
                        styles={{
                            control: (base) => ({
                                ...base,
                                borderColor: '#d1d5db',
                                boxShadow: "none",
                                '&.react-select__control--is-focused': {
                                    borderColor: '#7539ff',
                                    borderWidth: "3px",
                                },
                                borderRadius: "8px",
                                minHeight: "41px",
                            })
                        }}
                    />
                </div>
            )}

            {/* Action Buttons */}
            <div className="flex justify-end gap-3 mt-5">
                <button
                    onClick={() => navigate('/admin/mrin-list')}
                    className="px-5 py-1 rounded-md border border-gray-300 text-gray-700 hover:bg-gray-50"
                >
                    Cancel
                </button>
                {isEditMode && !isView && (
                    <button
                        onClick={handlePrint}
                        className="px-5 py-1 rounded-md text-white bg-purple-600 hover:bg-purple-700"
                    >
                        Print
                    </button>
                )}
                <button
                    onClick={() => {
                        // your rule: quantity issued + wip < requiredQty => shortage
                        const shortages = materialItems.filter(
                            item => (Number(item.inventoryqty || 0) + Number(item.wip || 0)) < Number(item.requiredQty || 0)
                        );
                        setInsufficientItems(shortages);
                        setShowConfirmModal(true);
                    }}
                    disabled={!isAllFieldsValid || isLoading || (!isEditMode && mrinPendingNumber >= 3)}
                    className={`
      text-white px-5 py-1 rounded-md shadow float-end
      ${isAllFieldsValid && !isLoading && !((!isEditMode) && mrinPendingNumber >= 3)
                            ? 'bg-green-600 hover:bg-green-700 shadow-lg hover:shadow-xl cursor-pointer'
                            : 'bg-gray-400 cursor-not-allowed opacity-50'
                        }
    `}
                >
                    {isLoading
                        ? 'Saving...'
                        : isEditMode
                            ? isView ? 'Print' : 'Update MRIN'
                            : mrinPendingNumber >= 3
                                ? '3 MRINs Pending'
                                : 'Generate MRIN'
                    }
                </button>

            </div>


            <DeleteConfirmationModal
                isOpen={isDeleteModalOpen}
                onClose={() => {
                    setIsDeleteModalOpen(false);
                    setDeletingMrinId(null);
                }}
                onConfirm={confirmDelete}
                isDeleting={isDeleting}
                title="Delete MRIN"
                message="Are you sure you want to delete this MRIN? This action cannot be undone."
            />

            <ConfirmationModal
                isOpen={showConfirmModal}
                title="Confirm Action"
                message={
                    isEditMode
                        ? "Are you sure you want to update this MRIN? Please confirm to proceed."
                        : "Are you sure you want to generate MRIN with current details? Please confirm to proceed."
                }
                confirmText={isEditMode ? isView ? "print" : "Update MRIN" : "Generate MRIN"}
                cancelText="Cancel"
                onConfirm={handleGenerateMRIN}
                onCancel={() => setShowConfirmModal(false)}
                isLoading={isLoading}
            >
                {insufficientItems.length > 0 && (
                    <div className="border border-orange-200 bg-orange-50 rounded-md p-3 text-left">
                        <p className="text-xs font-semibold text-orange-700 mb-2">
                            ⚠ {insufficientItems.length} material{insufficientItems.length > 1 ? "s" : ""} short on stock
                        </p>
                        <div className="max-h-40 overflow-y-auto">
                            <table className="w-full text-[11px]">
                                <thead>
                                    <tr className="text-gray-500">
                                        <th className="text-left py-1">Part</th>
                                        <th className="text-right py-1">Req</th>
                                        <th className="text-right py-1">WIP+Qty</th>
                                        <th className="text-right py-1">Short</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {insufficientItems.map(item => {
                                        const have = Number(item.inventoryqty || 0) + Number(item.wip || 0);
                                        const short = Number(item.requiredQty || 0) - have;
                                        return (
                                            <tr key={item.id} className="border-t border-orange-100">
                                                <td className="py-1 truncate max-w-30" title={item.partNumber}>
                                                    {item.partNumber}
                                                </td>
                                                <td className="text-right py-1">{item.requiredQty}</td>
                                                <td className="text-right py-1">{have.toFixed(3)}</td>
                                                <td className="text-right py-1 font-semibold text-orange-600">
                                                    {short.toFixed(3)}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </ConfirmationModal>
        </div>
    )
}

export default MRINEdit;