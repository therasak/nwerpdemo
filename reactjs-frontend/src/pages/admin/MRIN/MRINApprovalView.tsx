import type {RootState} from '@store/index';
import React, {useState, useEffect} from 'react'
import {useSelector} from 'react-redux';
import {useNavigate, useParams} from 'react-router-dom'
import axios from 'axios';
import Constants from '@constants/api';
import {toast} from 'react-toastify';
import AsyncSelect from "react-select/async";
import MRINPrintDocument from '@components/admin/MRINPrintDocument';
import {hasGoneThroughTdo, useMRINPageFormat, useMRINPrint} from '@hooks/useMRINPrint';
import type {MRINUpdatedUsers} from '@hooks/useMRINPrint';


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
    issuedQty: number;
    excessQty: number;
    grnNo: string;
    issuedDate: string;
    traceability: string;
    grnDetails: GrnDetail[];
    grnIds: string[];
    traceabilityArray: string[];
}

interface MRINData {
    _id: string;
    mrinNumber: number;
    saleOrderId: any;
    finalGood: any;
    shopOrderQty: number;
    bomId: any;
    rawMaterials: any[];
    customer?: any;
    saleOrder_details?: any;
    createdAt: string;
    updatedAt: string;
    isApproved: boolean;
    isTdo?: boolean;
    fromInsufficient?: boolean;
    updatedUsers?: MRINUpdatedUsers;
}

interface UserOptions {
    updatedById: string;
    firstName: string;
    lastName: string;
}


const MRINApprovalView: React.FC = () => {
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    const {id} = useParams<{id: string}>();
    const navigate = useNavigate();
    const {token, user} = useSelector((state: RootState) => state.auth);

    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [mrinData, setMrinData] = useState<MRINData | null>(null);
    const [materialItems, setMaterialItems] = useState<MaterialItem[]>([]);
    const [shopOrderQty, setShopOrderQty] = useState<number>(0);
    const [isApproveModalOpen, setIsApproveModalOpen] = useState<boolean>(false);
    const [isApproving, setIsApproving] = useState<boolean>(false);
    const [_customerName, setCustomerName] = useState<string>('');
    const [poNumber, setPoNumber] = useState<string>('');
    const [selectedUser, setSelectedUser] = useState<UserOptions | null>(null);
    const {printRef, handlePrint} = useMRINPrint();
    const pageFormat = useMRINPageFormat();


    // Fetch MRIN data by ID
    const fetchMRINData = async () => {
        if (!id) return;

        try {
            setIsLoading(true);

            const response = await axios.get(
                `${Constants.GET_MRIN_BY_ID}/${id}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                        "Content-Type": "application/json"
                    }
                }
            );

            const data = response?.data?.data;
            console.log("Fetched MRIN Data:", data);

            if (!data) {
                console.error("No data received");
                return;
            }

            setMrinData(data);
            setShopOrderQty(data.shopOrderQty || 0);

            // Set customer and PO info
            if (data.customer) {
                setCustomerName(data.customer.name || '');
            }

            if (data.saleOrder_details) {
                setPoNumber(data.saleOrder_details.poNumber || '');
            }

            // Process material items
            if (data.raw_materials && Array.isArray(data.raw_materials)) {
                const processedItems: MaterialItem[] = data.raw_materials.map((material: any, index: number) => {
                    const materialDetails = material.material_id;
                    const supplierDetails = material.supplier;

                    // Safely get the ID whether material_id is string or object
                    const materialId = typeof materialDetails === 'object'
                        ? materialDetails?._id
                        : materialDetails;

                    // Format GRN details if they exist
                    const grnDetails = material.grnDetails || [];
                    const grnIds = grnDetails.map((d: any) => d.grnId?._id || d.grnId).filter(Boolean);
                    const grnNumbers = grnDetails.map((d: any) => d.grnId?.grnNumber || '').filter(Boolean).join(', ');
                    const traceabilityArray = grnDetails.map((d: any) => d.grnId?.traceability || '').filter(Boolean);
                    const traceability = traceabilityArray.join(', ');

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
                        bomId: material.bom_id || data?.bom_id,
                        requiredQty: material.requiredQty || 0,
                        wip: material.wip || 0,
                        issuedQty: material.issuedQty || 0,
                        excessQty: material.excessQty || 0,
                        grnNo: material.grnNumbers || grnNumbers,
                        issuedDate: material.issuedDate ? new Date(material.issuedDate).toLocaleDateString('en-CA') : '',
                        traceability: material.traceability || traceability,
                        grnDetails: grnDetails,
                        grnIds: material.grnId || grnIds,
                        traceabilityArray: traceabilityArray,
                    };
                });

                setMaterialItems(processedItems);
            }

        } catch (error) {
            console.error("Error fetching MRIN data:", error);
            toast.error("Failed to load MRIN data");
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchMRINData();
    }, [id]);


    // Default the user selection to the logged-in user
    useEffect(() => {
        if (user && !selectedUser) {
            setSelectedUser({
                updatedById: user._id || user.id,
                firstName: user.firstName || '',
                lastName: user.lastName || '',
            });
        }
    }, [user]);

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

    // Handle MRIN approval
    const handleApproveMRIN = async () => {
        if (!id) return;

        try {
            setIsApproving(true);

            const response = await axios.put(
                `${Constants.APPROVE_MRIN}/${id}`,
                {approvedUser: selectedUser?.updatedById || user?._id || user?.id},
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                        "Content-Type": "application/json"
                    }
                }
            );

            if (response.data.success) {
                toast.success('MRIN approved successfully!');
                navigate('/admin/mrin-approval', {replace: true})
                setIsApproveModalOpen(false);

            } else {
                toast.error('Failed to approve MRIN');
            }

        } catch (error) {
            console.error("Error approving MRIN:", error);
            toast.error('Error approving MRIN. Please try again.');
        } finally {
            setIsApproving(false);
        }
    };

    const formatDate = (dateString: string) => {
        if (!dateString) return '-';
        return new Date(dateString).toLocaleDateString('en-GB', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        });
    };

    return (
        <div className="p-4">
            {/* Loading State */}
            {isLoading && (
                <div className="fixed inset-0 bg-black/20 flex items-center justify-center z-50">
                    <div className="bg-white p-4 rounded-lg shadow-lg">Loading...</div>
                </div>
            )}

            {/* Header with MRIN Number and Status */}
            <div className="flex justify-between items-center mb-4">
                <h1 className="text-xl font-semibold text-gray-800">
                    MRIN View - #{mrinData?.mrinNumber || 'N/A'}
                </h1>
                {/* <div className="flex items-center gap-2">
                    <span className={`px-3 py-1 text-xs font-semibold rounded-full ${
                        mrinData?.isApproved 
                            ? 'bg-green-100 text-green-800' 
                            : 'bg-yellow-100 text-yellow-800'
                    }`}>
                        {mrinData?.isApproved ? 'Approved' : 'Pending'}
                    </span>
                    <button
                        onClick={() => navigate('/admin/mrin-list')}
                        className="px-4 py-1 rounded-md border border-gray-300 text-gray-700 hover:bg-gray-50"
                    >
                        Back to List
                    </button>
                </div> */}
            </div>

            {/* Header section - Read Only */}
            <div className="w-full h-max border grid grid-cols-[15%_55%_15%_15%]">
                <div className='flex justify-center items-center p-2'>
                    {systemSettings?.company?.companyLogo && (
                        <img
                            src={systemSettings.company.companyLogo}
                            alt="company logo"
                            className='w-50 h-25 object-contain'
                        />
                    )}
                </div>
                <div className='border-l text-center border-r grid grid-cols-1 grid-rows-2'>
                    <div className='border-b flex justify-center items-center font-bold text-center'>
                        <span>MATERIAL REQUEST / ISSUE NOTE</span>
                    </div>
                    <div className='flex justify-center items-center'>v2.2</div>
                </div>
                <div className='border-r grid grid-rows-7'>
                    <div className='border-b text-[10px] pl-1 py-1'>CUSTOMER NAME</div>
                    <div className='border-b text-[10px] pl-1 py-1'>PART NO</div>
                    <div className='border-b text-[10px] pl-1 py-1'>PART DESCRIPTION</div>
                    <div className='border-b text-[10px] pl-1 py-1'>SHOP ORDER NO & DATE</div>
                    <div className='border-b text-[10px] pl-1 py-1'>SHOP ORDER QTY</div>
                    <div className='border-b text-[10px] pl-1 py-1'>CUSTOMER PO NO</div>
                    <div className='text-[10] pl-1 py-1'>CUSTOMER PO QTY</div>
                </div>
                <div className='grid grid-rows-7'>
                    <div className='border-b text-sm pl-1 py-1'>
                        {(mrinData?.customer?.code)}
                    </div>
                    <div className='border-b text-sm pl-1 py-1'>
                        {mrinData?.finalGood?.code || mrinData?.finalGood?.partNumber || '-'}
                    </div>
                    <div className='border-b text-sm pl-1 py-1'>
                        {mrinData?.finalGood?.description || mrinData?.finalGood?.name || '-'}
                    </div>
                    <div className='border-b text-sm pl-1 py-1'>
                        {mrinData?.saleOrder_details?.saleOrderNumber || '-'}
                    </div>
                    <div className='border-b text-sm pl-1 py-1'>
                        {shopOrderQty}
                    </div>
                    <div className='border-b text-sm pl-1 py-1'>
                        {poNumber || mrinData?.saleOrder_details?.poNumber || '-'}
                    </div>
                    <div className='text-sm pl-1 py-1'>
                        {shopOrderQty}
                    </div>
                </div>
            </div>

            {/* Table Header Section */}
            <div className='w-full h-max border-t-0 border-b border-r border-l grid grid-cols-13 bg-gray-50'>
                {/* <div className='border-r text-center text-xs py-2 font-medium'>SUPPLIER NAME</div> */}
                <div className='border-r text-center text-xs py-2 font-medium'>PART NUMBER</div>
                <div className='border-r text-xs text-center py-2 font-medium'>PART DESCRIPTION</div>
                <div className='border-r text-xs text-center py-2 font-medium'>COLOR</div>
                <div className='border-r text-xs text-center py-2 font-medium'>UOM</div>
                <div className='border-r text-xs text-center py-2 font-medium'>BOM</div>
                <div className='border-r text-xs text-center py-2 font-medium'>REQUIRED QTY</div>
                <div className='border-r text-xs text-center py-2 font-medium'>WIP STOCK</div>
                <div className='border-r text-xs text-center py-2 font-medium'>ISSUED QTY</div>
                <div className='border-r text-xs text-center py-2 font-medium'>EXCESS QTY</div>
                <div className='border-r text-xs text-center py-2 font-medium'>GRN No/PGRN No</div>
                <div className='border-r text-xs text-center py-2 font-medium'>ISSUED DATE</div>
                <div className='text-xs text-center py-2 font-medium'>LOT TRACEABILITY</div>
            </div>

            {/* Table Data rows - Read Only */}
            {materialItems.map((item) => (
                <div key={item.id} className='w-full h-max border border-t-0 grid grid-cols-13 text-xs hover:bg-gray-50'>
                    {/* <div className='border-r text-center py-2 px-1' title={item.supplierName}>{item.supplierName}</div> */}
                    <div className='border-r text-center py-2 px-1' title={item.partNumber}>{item.partNumber}</div>
                    <div className='border-r text-center py-2 px-1' title={item.partDescription}>{item.partDescription}</div>
                    <div className='border-r text-center py-2 px-1' title={item.color}>{item.color}</div>
                    <div className='border-r text-center py-2 px-1'>{item.uom}</div>
                    <div className='border-r text-center py-2 px-1'>{item.bom}</div>
                    <div className='border-r text-center py-2 px-1 font-semibold'>{Math.floor(item.requiredQty * 100) / 100}</div>
                    <div className='border-r text-center py-2 px-1 font-semibold'>{item.wip || 0}</div>
                    <div className={`border-r text-center py-2 px-1 font-semibold ${item.issuedQty > 0 && ' text-blue-700'}`}>
                        {item.issuedQty || 0}
                    </div>
                    <div className={`border-r text-center py-2 px-1 font-semibold ${item.excessQty > 0 && ' text-orange-700'}`}>
                        {item.excessQty ?? 0}
                    </div>
                    <div className='border-r p-1 relative group'>
                        <div
                            className={`h-8 px-2 text-xs border border-gray-300 rounded-sm flex items-center overflow-x-auto whitespace-nowrap ${item.grnDetails?.length ? 'bg-blue-50' : ''
                                }`}
                            style={{width: '100%'}}
                            title={item.grnDetails?.map(d => `${d.grnNumber}`).join(', ')}
                        >
                            {item.grnDetails?.map(d => `${d.grnNumber}`).join(', ')}
                        </div>
                    </div>
                    <div className='border-r text-center py-2 px-1'>
                        {item.issuedDate ? formatDate(item.issuedDate) : '-'}
                    </div>
                    <div className='p-1 relative group'>
                        <div
                            className={`h-8 px-2 text-xs border border-gray-300 rounded-sm flex items-center overflow-x-auto whitespace-nowrap ${item.traceabilityArray?.length ? 'bg-purple-50' : ''
                                }`}
                            style={{width: '100%'}}
                            title={item.grnDetails?.map(d => `${d.traceability}`).join(', ')}
                        >
                            {item?.traceability}

                        </div>
                    </div>
                </div>
            ))}

            {materialItems.length === 0 && !isLoading && (
                <div className="w-full border border-t-0 p-8 text-center text-gray-500">
                    No materials found for this MRIN
                </div>
            )}

            {/* Footer with timestamps */}
            <div className="mt-6 flex justify-between text-xs text-gray-500 border-t pt-4">
                <div>
                    Created: {mrinData?.createdAt ? formatDate(mrinData.createdAt) : '-'}
                </div>
                <div>
                    Last Updated: {mrinData?.updatedAt ? formatDate(mrinData.updatedAt) : '-'}
                </div>
            </div>

            {!mrinData?.isApproved && (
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
                    onClick={() => navigate('/admin/mrin-approval')}
                    className="px-5 py-1 rounded-md border border-gray-300 text-gray-700 hover:bg-gray-50"
                >
                    Back
                </button>
                <button
                    onClick={handlePrint}
                    disabled={!mrinData}
                    className="px-5 py-1 rounded-md text-white bg-purple-600 hover:bg-purple-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
                >
                    Print
                </button>
                <button
                    onClick={() => setIsApproveModalOpen(true)}
                    disabled={mrinData?.isApproved}
                    className={
                        `px-5 py-1 rounded-md text-white
                        ${mrinData?.isApproved ? 'bg-gray-400 cursor-not-allowed' : 'bg-purple-600 hover:bg-gray-950'}`
                    }
                >
                    {mrinData?.isApproved ? 'Already Approved' : 'Approve'}
                </button>
            </div>

            {/* Printable MRIN (hidden on screen) */}
            <div className="hidden">
                <MRINPrintDocument
                    ref={printRef}
                    header={{
                        customerCode: mrinData?.customer?.code,
                        partNumber: mrinData?.finalGood?.code || mrinData?.finalGood?.partNumber,
                        partDescription: mrinData?.finalGood?.description || mrinData?.finalGood?.name,
                        mrinNumber: mrinData?.mrinNumber,
                        shopOrderQty,
                        poNumber: poNumber || mrinData?.saleOrder_details?.poNumber,
                        poQty: mrinData?.saleOrder_details?.product?.qty,
                    }}
                    items={materialItems}
                    updatedUsers={mrinData?.updatedUsers}
                    showTdo={hasGoneThroughTdo(mrinData)}
                    pageFormat={pageFormat}
                />
            </div>

            {/* Approval Modal */}
            {isApproveModalOpen && (
                <>
                    {/* Backdrop */}
                    <div
                        className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
                        onClick={() => !isApproving && setIsApproveModalOpen(false)}
                    />

                    {/* Modal */}
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                        <div className="relative w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
                            <h3 className="text-lg font-bold text-gray-900 text-center">
                                Approve {mrinData?.mrinNumber}
                            </h3>

                            <p className="mt-2 text-sm text-gray-600 text-center">
                                Are you sure you want to approve this MRIN? This action cannot be undone.
                            </p>

                            <div className="mt-6 grid grid-cols-2 gap-4">
                                <button
                                    onClick={() => setIsApproveModalOpen(false)}
                                    disabled={isApproving}
                                    className="border border-gray-300 rounded-md px-4 py-2 text-sm hover:bg-gray-50 disabled:opacity-50"
                                >
                                    Cancel
                                </button>

                                <button
                                    onClick={handleApproveMRIN}
                                    disabled={isApproving}
                                    className="bg-green-600 text-white rounded-md px-4 py-2 text-sm hover:bg-green-700 disabled:opacity-50"
                                >
                                    {isApproving ? "Approving..." : "Confirm"}
                                </button>
                            </div>
                        </div>
                    </div>
                </>
            )}
        </div>
    )
}

export default MRINApprovalView;