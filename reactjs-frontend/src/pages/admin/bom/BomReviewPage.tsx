import React, {useEffect, useRef, useState} from 'react';
import {useLocation, useNavigate, useSearchParams} from 'react-router-dom';
import {useSelector} from "react-redux";
import type {RootState} from "@store/index";
import {useReactToPrint} from 'react-to-print';
import Constants from '@constants/api';
import axios from 'axios';
import {toast} from 'react-toastify';
// import type BomReviewEdit from './BomReviewEdit';
import AsyncSelect from "react-select/async";

// import {tr} from 'date-fns/locale/tr';

interface RawMaterial {
    _id: string;
    material_id: {
        _id: string;
        name: string;
        selling_price: number;
        unit: string;
        color: string;
        supplier_part_number: string;
        description: string;
        code: string;
    };
    quantity: number;
    supplier: string;
    supplier_id?: string;
}

interface FinalGood {
    _id: string;
    code: string;
    name: string;
    description: string;
}

interface Customer {
    email: string;
    name: string;
    phone: string;
    id: string;
}

interface UserOptions {
    updatedById: string;
    firstName: string;
    lastName: string;
}


interface RevisionEntry {
    _id: string;
    id: string;

    rev_no: number;
    rev_date: string;

    reason_for_revision: string;

    createdBy?: {
        firstName: string;
        lastName: string;
    };

    createdDate?: string;

    reviewedBy?: {
        firstName: string;
        lastName: string;
    };

    reviewedDate?: string;

    approvedBy?: {
        firstName: string;
        lastName: string;
    };

    approvedDate?: string;
}

interface BOM {
    _id: string;
    id: string;
    bom_id: number;
    final_good: FinalGood;
    raw_materials: RawMaterial[];
    customer_data: Customer;
    status: number;
    updatedDates: RevisionEntry[];
    updatedById: {
        firstName?: string,
        lastName?: string
    }
    createdAt: string;
    updatedAt: string;
    document_no: string;
    revision_no?: string;
    rohs_reach_compliance?: boolean;
    document_date: string;
    isApproved?: boolean;
    isReviewed?: boolean;
    approvedBy?: {
        firstName?: string,
        lastName?: string
    };
    approvedDate?: string;
    approve_no?: number;
    approveReason?: string;
    __v?: number;
}

interface LocationState {
    bomData: BOM;
    productData: any;
}

interface PageFormat {
    _id: string;
    moduleName: string;
    formatNo: string;
    formatDate: string;
    createdAt: string;
    isActive: boolean;
}

const BomReviewPage: React.FC = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();

    // Return to the review list with the same search/page/limit the user came from
    const reviewListUrl = (() => {
        const params = new URLSearchParams();
        (['search', 'limit', 'page'] as const).forEach((key) => {
            const value = searchParams.get(key);
            if (value) params.set(key, value);
        });
        const query = params.toString();
        return `/admin/bom-review${query ? `?${query}` : ''}`;
    })();
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    const {token} = useSelector((state: RootState) => state.auth);

    const {bomData, productData} = (location.state as LocationState) || {};
    const [pageFormat, setPageFormat] = useState<PageFormat>();
    const [_isSubmitting, setIsSubmitting] = useState(false);

    // const [reviewdBy, setReviewedBy] = useState<string>("");
    const [selectedUser, setSelectedUser] = useState<UserOptions | null>(null);


    const componentRef = useRef<HTMLDivElement>(null);
    const handlePrint = useReactToPrint({
        contentRef: componentRef,
        documentTitle: "Invoice",
        pageStyle: `
            @page {
            size: auto;
            margin: 5mm 5mm 2mm 2mm;
            }
            @page:first {
              margin: 2mm;
            }
    
            .page-break {
            page-break-before: always;
            }
        `,
    });

    useEffect(() => {
        fetchPageFormat();
    }, []);

    const fetchPageFormat = async () => {
        try {
            const res = await axios.get(
                `${Constants.GET_FORMAT_BY_MODULE_URL}/BOM`,
                {headers: {Authorization: `Bearer ${token}`}},
            );
            setPageFormat(res.data.data);
        } catch (error) {
            console.error('Error fetching page format:', error);
        }
    };

    const handleReview = async (_e: React.MouseEvent<HTMLButtonElement>) => {
        // setFormErrors({});

        try {
            setIsSubmitting(true);
            if(!selectedUser){
                toast.warning("Please select the Reviwed User")
                return 
            }

            const config = {
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json"
                }
            };
            const bomPayload = {
                final_good: productData?._id,
                updatedById:selectedUser?.updatedById
                //     raw_materials: invoiceFormData.items
                //         .filter(item => item.id && item.qty)
                //         .map(item => ({
                //             material_id: item.id,
                //             quantity: item.qty,
                //             supplier_id: item.supplierId
                //         })),
                //     updatedById: formData.updatedById,
                //     reason: formData.reason,
                //     document_no: formData.document_no,
                //     document_date: formData.document_date
            };

            await axios.post(Constants.REVIEW_BOM, bomPayload, config);
            toast.success("BOM reviewed successfully!");
            navigate(reviewListUrl);
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Something went wrong");
        } finally {
            setIsSubmitting(false);
        }
    };

    const loadUserOptions = async (inputValue: string): Promise<UserOptions[]> => {
        if (!inputValue) return [];

        try {
            const response = await axios.get(`${Constants.GET_RECENT_USERS_WITH_SEARCH_URL}`, {
                params: {search: inputValue, limit: 100, page: 1},
                headers: {'Authorization': `Bearer ${token}`}
            });

            return response.data.data.map((user: any) => ({
                updatedById: user.userId,
                firstName: user.firstName,
                lastName: user.lastName
            }));
        } catch (error) {
            console.error("Error fetching Users:", error);
            return [];
        }
    };

    const handleUserChange = (selectedOption: UserOptions | null) => {
        setSelectedUser(selectedOption);
        // setFormData(prev => ({
        //     ...prev,
        //     updatedById: selectedOption?.updatedById || user?.id || user?._id || '',
        // }));
    };

    // Refresh / Direct URL protection
    if (!bomData) {
        return (
            <div className="flex flex-col items-center justify-center h-[70vh]">
                <p className="text-gray-600 text-lg mb-4">
                    No BOM data found.
                </p>
                <button
                    onClick={() => navigate('/admin/bom')}
                    className="px-5 py-2 bg-purple-600 text-white rounded hover:bg-purple-700"
                >
                    Go Back
                </button>
            </div>
        );
    }

    console.log(productData.customer, "productData");

    const latestRevision =
        bomData?.updatedDates?.length
            ? bomData.updatedDates[bomData.updatedDates.length - 1]
            : null;
    console.log(latestRevision);

    return (
        <div className="p-6">

            <div ref={componentRef} className="font-sans">
                {/* HEADER  */}
                <div className="bg-white border border-gray-300">
                    <div className="p-5 bg-gray-200 border-b-2  border-gray-300 flex items-center relative">
                        {/* Logo on the left */}
                        <img
                            src={`${systemSettings?.company?.companyLogo}`}
                            alt="Company Logo"
                            className="h-12  absolute left-3 top-1/2 transform -translate-y-1/2"
                        />

                        {/* Centered text */}
                        <h2 className="text-s font-bold text-gray-800 tracking-wide mx-auto">
                            NEXT WIRING HARNESS TECHNOLOGIES
                        </h2>
                    </div>


                    {/* Header Information Tables */}
                    <table className="w-full border-collapse border border-gray-300 text-sm">
                        <tbody>
                            {/* ROW 1 */}
                            <tr>
                                <td className="border border-gray-300 px-2 py-1 font-medium w-1/4">PART NAME</td>
                                <td className="border border-gray-300 px-2 py-1 w-1/4">{productData?.name || "N/A"}</td>
                                <td className="border border-gray-300 px-2 py-1 font-medium w-1/4">CUSTOMER NAME</td>
                                <td className="border border-gray-300 px-2 py-1 w-1/4">{productData.customer?.code || "N/A"}</td>
                            </tr>

                            {/* ROW 2 */}
                            <tr>
                                <td className="border border-gray-300 px-2 py-1 font-medium">INTERNAL PART NUMBER</td>
                                <td className="border border-gray-300 px-2 py-1">{productData?.code || "N/A"} / {productData?.supplier_part_number}</td>
                                <td className="border border-gray-300 px-2 py-1 font-medium">DRAWING NUMBER</td>
                                <td className="border border-gray-300 px-2 py-1">{bomData.final_good?.code || "N/A"}</td>
                            </tr>

                            {/* ROW 3 */}
                            <tr>
                                <td className="border border-gray-300 px-2 py-1 font-medium">REVISION</td>
                                <td className="border border-gray-300 px-2 py-1">
                                    {/* Fall back to the revision count for BOMs saved
                                        before revision_no was entered on the form. */}
                                    {bomData?.revision_no || (bomData?.updatedDates?.length - 1) || "N/A"}
                                </td>
                                <td className="border border-gray-300 px-2 py-1 font-medium">DATE / DOCUMENT NO</td>
                                <td className="border border-gray-300 px-2 py-1">
                                    <div className="flex flex-col">
                                        <span>{bomData?.document_date?.split('T')[0] || ""}  </span>
                                        <span>{bomData?.document_no || "N/A"}</span>
                                    </div>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                {/* BOM TABLE */}
                <div className="bg-white mt-4">
                    {/* TITLE */}
                    <div className="bg-gray-200 flex justify-center items-center border border-black">
                        <span className="p-2 font-bold text-black w-full text-center text-sm">
                            BILL OF MATERIAL
                        </span>
                    </div>

                    {/* Materials Table */}
                    <table className="w-full border-collapse border border-black text-sm">
                        <thead>
                            <tr className="bg-gray-100 text-black font-semibold">
                                <th className="border border-black px-2 py-1">ITEM NO</th>
                                <th className="border border-black px-2 py-1">INTERNAL PART NO</th>
                                <th className="border border-black px-2 py-1">SUPPLIER PART NO</th>
                                <th className="border border-black px-2 py-1">DESCRIPTION</th>
                                <th className="border border-black px-2 py-1">COLOUR</th>
                                <th className="border border-black px-2 py-1">QTY</th>
                                <th className="border border-black px-2 py-1">UOM</th>
                            </tr>
                        </thead>
                        <tbody>
                            {bomData.raw_materials.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="border border-black p-4 text-center text-gray-500">
                                        No raw materials found for this BOM
                                    </td>
                                </tr>
                            ) : (
                                bomData.raw_materials.map((item, index) => (
                                    <tr key={item._id} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50 hover:bg-blue-50'}>
                                        <td className="border border-black px-2 py-1 text-center">{index + 1}</td>
                                        <td className="border border-black px-2 py-1">{item.material_id?.code || 'N/A'}</td>
                                        <td className="border border-black px-2 py-1">{item.material_id?.supplier_part_number || 'N/A'}</td>
                                        <td className="border border-black px-2 py-1 text-left">{item.material_id?.description || 'N/A'}</td>
                                        <td className="border border-black px-2 py-1 text-center">{item.material_id?.color || 'N/A'}</td>
                                        <td className="border border-black px-2 py-1 text-center">{item.quantity}</td>
                                        <td className="border border-black px-2 py-1 text-center">{item.material_id?.unit || '-'}</td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Compliance Section */}
                <table className="w-full border-collapse border border-black mt-4 text-sm">
                    <tbody>
                        <tr>
                            <td className="p-2 text-center border-r border-black font-medium">ROHS / REACH COMPLIANCE</td>
                            <td className="p-2 text-center border-l border-black font-medium">
                                YES {bomData?.rohs_reach_compliance === true && <span className="font-bold">✓</span>}
                            </td>
                            <td className="p-2 text-center border-l border-black font-medium">
                                NO {bomData?.rohs_reach_compliance === false && <span className="font-bold">✓</span>}
                            </td>
                        </tr>
                    </tbody>
                </table>

                {/* Revision History Table */}
                <table className="w-full border-collapse border border-black mt-4 text-sm">
                    <thead>
                        <tr className="bg-gray-200">
                            <th className="border border-black text-center p-2 w-1/4">Rev No</th>
                            <th className="border border-black text-center p-2 w-2/5">Reason For Revision</th>
                            <th className="border border-black text-center p-2 w-1/5">Rev.Date</th>
                            <th className="border border-black text-center p-2 w-1/5"></th>
                        </tr>
                    </thead>
                    <tbody>

                        {(() => {
                            const isApproved = bomData?.isApproved;
                            const revisions = bomData?.updatedDates || [];

                            // If approved, show last 4 revisions + 1 approved row = 5 total
                            // If not approved, show last 5 revisions
                            const revisionsToShow = isApproved
                                ? revisions.slice(-4)
                                : revisions.slice(-5);

                            return (
                                <>
                                    {revisionsToShow.length > 0 ? (
                                        revisionsToShow.map((rev, index) => (
                                            <tr key={index} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50 hover:bg-blue-50'}>
                                                <td className="border border-black text-center p-2">{rev.rev_no}</td>
                                                <td className="border border-black text-center p-2 capitalize">{rev.reason_for_revision || 'N/A'}</td>
                                                <td className="border border-black text-center p-2">{rev.rev_date ? new Date(rev.rev_date).toLocaleDateString('en-GB') : 'N/A'}</td>
                                                <td className="border border-black text-center p-2"></td>
                                            </tr>
                                        ))
                                    ) : (
                                        !isApproved && (
                                            <tr>
                                                <td colSpan={4} className="border border-black text-center p-2">No revision history available.</td>
                                            </tr>
                                        )
                                    )}

                                    {/* {isApproved && (
                                        <tr>
                                            <td className="border border-black text-center p-2">{bomData?.approve_no}</td>
                                            <td className="border border-black text-center p-2 capitalize">{bomData?.approveReason || 'None'}</td>
                                            <td className="border border-black text-center p-2">{bomData?.approvedDate ? new Date(bomData?.approvedDate).toLocaleDateString('en-GB') : 'N/A'}</td>
                                            <td className="border border-black text-center p-2"></td>
                                        </tr>
                                    )} */}
                                </>
                            );
                        })()}

                    </tbody>
                </table>

                {/* Approval Section */}
                <table className="w-full border-collapse border border-black mt-4 text-sm">
                    <thead>
                        <tr className="bg-gray-200">
                            <th className="border border-black text-center p-2 w-1/3">PREPARED BY</th>
                            <th className="border border-black text-center p-2 w-1/3">REVIEWED BY</th>
                            <th className="border border-black text-center p-2 w-1/3">APPROVED BY</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <td className="border border-black py-5 text-center">
                                {latestRevision?.createdBy
                                    ? `${latestRevision.createdBy.firstName} ${latestRevision.createdBy.lastName}`
                                    : "N/A"}
                            </td>
                            <td className="border border-black py-5 text-center">
                                {latestRevision?.reviewedBy
                                    ? `${latestRevision.reviewedBy.firstName} ${latestRevision.reviewedBy.lastName}`
                                    : "N/A"}
                            </td>
                            <td className="border border-black py-5 text-center">
                                {latestRevision?.approvedBy
                                    ? `${latestRevision.approvedBy.firstName} ${latestRevision.approvedBy.lastName}`
                                    : "N/A"}
                            </td>
                        </tr>
                    </tbody>
                </table>

                {/* Footer */}
                <div className="border border-black bg-gray-100 mt-4">
                    <p className="text-[10px] text-left pl-2 py-1 font-bold">
                        FORMAT NUMBER: {pageFormat?.formatNo} dt:{" "}
                        {pageFormat?.formatDate ? new Date(pageFormat.formatDate).toLocaleDateString("en-GB") : ""}
                    </p>
                </div>
            </div>
            {/* User */}
            <div className='flex flex-row gap-5'>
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
            </div>



            {/* FOOTER ACTIONS */}
            <div className="flex justify-end gap-3 mt-6">
                <button
                    onClick={() => navigate(-1)}
                    className="px-5 py-2 border border-gray-300 rounded hover:bg-gray-50"
                >
                    Back
                </button>

                <button
                    type="button"
                    disabled={bomData?.isReviewed }
                    className={`px-6 py-2 border border-yellow-500 bg-yellow-500 text-white rounded-md  ${bomData?.isReviewed ? 'cursor-not-allowed opacity-50' : 'hover:bg-yellow-600'}`}
                    onClick={handleReview}
                // disabled={bomData?.isApproved}  // Disable if already approved
                >
                    Review
                </button>

                <button onClick={handlePrint}
                    className="px-5 py-2 bg-purple-600 text-white rounded hover:bg-purple-700"

                >
                    Save / Print
                </button>

            </div>
        </div>
    );
};

export default BomReviewPage;
