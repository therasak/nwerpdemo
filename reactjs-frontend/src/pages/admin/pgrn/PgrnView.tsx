import type {RootState} from '@store/index';
import React, {useEffect, useRef, useState} from 'react';
import {useSelector} from 'react-redux';
import {useParams, useNavigate} from 'react-router-dom';
import axios from 'axios';
import Constants from '@constants/api';
import {toast} from 'react-toastify';
import {useReactToPrint} from 'react-to-print';

interface PGRNItem {
    _id: string;
    woDate: string;
    productId: string;
    productName: string;
    shopOrderNo: number;
    returnQty: number;
    uom: string;
    packingCondition: string;
    remark: string;
}

interface processUsers {
    _id: string;
    firstName: string;
    lastName: string;
}

interface PGRN {
    _id: string;
    pgrnNumber: string;
    pgrnDate: string;
    product: PGRNItem[];
    status: string;
    createdById: processUsers;
    reviewdBy: processUsers;
    approvedBy: processUsers;
}
interface PageFormat {
    _id: string;
    moduleName: string;
    formatNo: string;
    formatDate: string;
    createdAt: string;
    isActive: boolean;
}

const PgrnView: React.FC = () => {
    const {id} = useParams<{id: string}>();
    const navigate = useNavigate();
    const {token} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);

    const [pgrn, setPgrn] = useState<PGRN | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [pageFormat, setPageFormat] = useState<PageFormat>();
    const [_loading, setLoading] = useState(false);



    const componentRef = useRef<HTMLDivElement>(null);
    const handlePrint = useReactToPrint({
        contentRef: componentRef,
        documentTitle: "PGRN",
        pageStyle: `
                @page {
                size: auto;
                margin: 3mm 3mm 3mm 3mm;
                }
                @page:first {
                  margin: 3mm;
                }
        
                .page-break {
                page-break-before: always;
                }
            `,
    });

    // Fetch Page Formate
    const fetchPageFormat = async () => {
        try {
            setLoading(true);
            const res = await axios.get(
                `${Constants.GET_FORMAT_BY_MODULE_URL}/PGRN`,
                {headers: {Authorization: `Bearer ${token}`}},
            );
            setPageFormat(res.data.data);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!id) return;

        const fetchPGRN = async () => {
            try {
                setIsLoading(true);
                const response = await axios.get(`${Constants.GET_PGRN_DATA}/${id}`, {
                    headers: {Authorization: `Bearer ${token}`}
                });
                setPgrn(response.data.data);
            } catch (error) {
                console.error("Error fetching PGRN:", error);
                toast.error("Failed to load PGRN data");
            } finally {
                setIsLoading(false);
            }
        };

        fetchPGRN();
        fetchPageFormat();
    }, [id, token]);


    if (isLoading) {
        return (
            <div className="flex justify-center items-center h-64">
                <p className="text-gray-500 font-semibold">Loading PGRN...</p>
            </div>
        );
    }

    if (!pgrn) {
        return (
            <div className="flex justify-center items-center h-64">
                <p className="text-gray-500 font-semibold">PGRN not found</p>
            </div>
        );
    }


    return (
        <div className="space-y-4">
            <div className="border border-black text-xs w-full" ref={componentRef}>

                {/* Top Header */}
                <div className="grid grid-cols-[20%_80%] items-center border-b border-black">
                    <div className="flex justify-center p-2">
                        <img
                            src={systemSettings?.company?.siteLogo}
                            alt="Company Logo"
                            className="w-36 object-contain"
                        />
                    </div>

                    <div className="text-center font-bold text-sm">
                        NEXT WIRING HARNESS TECHNOLOGIES
                    </div>
                </div>


                {/* Second Header */}
                <div className="grid grid-cols-[70%_30%] border-b border-black">

                    <div className="flex items-center justify-center font-bold py-2">
                        PRODUCTION GOODS RETURN NOTE
                    </div>

                    <div className="border-l border-black text-xs">
                        <div className="border-b border-black px-2 py-1 flex justify-between">
                            <span className="font-semibold">PGRN NO</span>
                            <span>{pgrn.pgrnNumber}</span>
                        </div>

                        <div className="px-2 py-1 flex justify-between">
                            <span className="font-semibold">DATE</span>
                            <span>{new Date(pgrn.pgrnDate).toLocaleDateString("en-IN")}</span>
                        </div>
                    </div>

                </div>


                {/* Table */}
                <table className="w-full border-collapse text-xs">

                    <thead className="bg-gray-50">
                        <tr className="text-center uppercase">

                            <th className="border border-black p-2 w-24">
                                W/O Date
                            </th>

                            <th className="border border-black p-2">
                                Part Description
                            </th>

                            <th className="border border-black p-2 w-28">
                                Shop Order
                            </th>

                            <th className="border border-black p-2 w-24">
                                Return Qty
                            </th>

                            <th className="border border-black p-2 w-16">
                                UOM
                            </th>

                            <th className="border border-black p-2 w-26">
                                Packing Condition
                            </th>

                            <th className="border border-black p-2 w-36">
                                Remarks
                            </th>

                        </tr>
                    </thead>
                    <tbody>
                        {pgrn.product.map((item) => (
                            <tr key={item._id} className="text-center">

                                <td className="border border-black p-2">
                                    {new Date(item.woDate).toLocaleDateString("en-IN")}
                                </td>

                                <td className="border text-xs border-black p-2 ">
                                    {item.productName}
                                </td>

                                <td className="border border-black p-2">
                                    {item.shopOrderNo}
                                </td>

                                <td className="border border-black p-2">
                                    {item.returnQty}
                                </td>

                                <td className="border border-black p-2">
                                    {item.uom}
                                </td>

                                <td className="border border-black p-2 ">
                                    {item.packingCondition || "-"}
                                </td>

                                <td className="border border-black p-2 text-left">
                                    {item.remark || "-"}
                                </td>

                            </tr>
                        ))}

                    </tbody>

                </table>


                {/* Footer Signatures */}
                <div className="grid grid-cols-3 grid-rows-2 text-center text-xs mt-16">

                    <div className="border-t border-black py-2">
                        Prepared By
                    </div>


                    <div className="border-t border-black py-2">
                        Reviewed By
                    </div>

                    <div className="border-t border-black py-2">
                        Approved By
                    </div>

                    <div className='font-bold'>{pgrn.createdById.firstName}{pgrn.createdById.lastName}</div>
                    <div className='font-bold'>{pgrn.reviewdBy.firstName}{pgrn.reviewdBy.lastName}</div>
                    <div className='font-bold'>{pgrn.approvedBy.firstName}{pgrn.approvedBy.lastName}</div>


                </div>


                {/* Format Number */}
                <div className="border-t border-black text-xs font-semibold px-2 py-1">
                    FORMAT NUMBER: {pageFormat?.formatNo} dt:{" "}
                    {pageFormat?.formatDate
                        ? new Date(pageFormat.formatDate).toLocaleDateString("en-GB")
                        : ""}
                </div>


            </div>

            {/* Action Buttons */}
            <div className="flex justify-end gap-3 mt-6">
                <button
                    onClick={() => navigate("/admin/pgrn-list")}
                    className="px-5 py-1 rounded-md border border-gray-400 text-gray-600 hover:bg-gray-100"
                >
                    Back
                </button>
                <button className="bg-purple-600 text-white px-3 py-1 rounded"
                    onClick={handlePrint}
                >
                    Print / Save PDF
                </button>
            </div>
        </div>
    );
};

export default PgrnView;