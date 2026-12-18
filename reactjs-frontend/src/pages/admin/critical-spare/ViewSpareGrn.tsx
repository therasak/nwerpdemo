import React, {useEffect, useState} from 'react';
import axios from 'axios';
import {useParams, useNavigate} from 'react-router-dom';
import {useSelector} from 'react-redux';
import type {RootState} from '@store/index';
import {toast} from 'react-toastify';
import Constants from '@constants/api';
import FullPageLoader from '@components/admin/FullPageLoader';

interface GrnItem {
    id: string;
    spareName: string;
    spareCode: string;
    unit?: {unit_name: string};
    qty: number;
    qtyReceived: number;
}

interface BreakdownItem {
    productId: string;
    note: string;
    quantity: number;
    traceability: string;
}

interface GrnData {
    id: string;
    grnNumber: string;
    grnDate: string;
    purchaseOrderId: string;
    billOfEntry: string;
    invoiceNumber: string;
    invoiceDate: string;
    billFrom: any;
    billTo: any;
    items: GrnItem[];
    breakdown: BreakdownItem[];
}

const formatDate = (d?: string) => {
    if (!d) return '';
    const date = new Date(d);
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const yyyy = date.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
};

const ViewSpareGrn: React.FC = () => {
    const {id} = useParams<{id: string}>();
    const navigate = useNavigate();
    const {token} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);

    const [grn, setGrn] = useState<GrnData | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchGrn();
    }, [id]);

            console.log("BDB")

    const fetchGrn = async () => {
        try {
            setLoading(true);
            const res = await axios.get(`${Constants.GET_SPARE_GRN_BY_ID_URL}/${id}`, {
                headers: {Authorization: `Bearer ${token}`},
            });
            setGrn(res.data.data);
        } catch (error: any) {
            console.error('Error fetching GRN:', error);
            toast.error(error.response?.data?.message || 'Failed to load GRN');
            navigate('/admin/spare-grn-list');
        } finally {
            setLoading(false);
        }
    };

    // const getTraceabilityForItem = (spareId: string) =>
    //     (grn?.breakdown || [])
    //         .filter((b) => b.productId === spareId)
    //         .map((b) => b.traceability)
    //         .filter(Boolean)
    //         .join(', ');

    if (loading) return <FullPageLoader />;
    if (!grn) return null;

    const supplierName = grn.billTo?.supplier_name || '';
    // const companyName =
    //     grn.billFrom?.companyName ||
    //     [grn.billFrom?.firstName, grn.billFrom?.lastName].filter(Boolean).join(' ') ||
    //     '';

    const rows = [...grn.items];
    // pad to at least 7 rows so the printed table keeps its shape
    while (rows.length < 7) rows.push(null as any);

    return (
        <div className="bg-white min-h-screen p-4">
            <div className="max-w-6xl mx-auto">

                <div className="flex justify-end mb-2 print:hidden gap-2">
                    <button
                        onClick={() => navigate('/admin/spare-grn-list')}
                        className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
                    >
                        Back
                    </button>
                    <button
                        onClick={() => window.print()}
                        className="px-4 py-2 text-sm font-medium text-white bg-purple-600 rounded-md hover:bg-purple-700"
                    >
                        Print
                    </button>
                </div>

                <div className="border border-gray-900 text-xs">

                    {/* Title bar */}
                    <div className="grid grid-cols-[80px_1fr] border-b border-gray-900">
                        <div className="border-r border-gray-900 flex items-center justify-center p-1">
                            {systemSettings?.company?.siteLogo && (
                                <img src={systemSettings.company.siteLogo} alt="" className="max-h-10" />
                            )}
                        </div>
                        <div className="flex items-center justify-center font-bold text-sm py-2">
                            GRN (GOODS RECEIPT NOTE)
                        </div>
                    </div>

                    {/* Row 1: Bill of entry / PO No / GRN No */}
                    <div className="grid grid-cols-3 border-b border-gray-900">
                        <div className="border-r border-gray-900 p-1.5">
                            <span className="font-medium">Bill of entry NO. Date: </span>
                            {grn.billOfEntry}
                        </div>
                        <div className="border-r border-gray-900 p-1.5">
                            <span className="font-medium">P.O No: </span>
                            <span className="font-bold">{grn.purchaseOrderId}</span>
                        </div>
                        <div className="p-1.5">
                            <span className="font-medium">GRN No: </span>
                            <span className="font-bold">{grn.grnNumber}</span>
                        </div>
                    </div>

                    {/* Row 2: Supplier / Invoice / GRN Date */}
                    <div className="grid grid-cols-3 border-b border-gray-900">
                        <div className="border-r border-gray-900 p-1.5">
                            <span className="font-medium">Supplier: </span>
                            <span className="font-bold">{supplierName}</span>
                        </div>
                        <div className="border-r border-gray-900 p-1.5">
                            <span className="font-medium">Invoice No / Date: </span>
                            <span className="font-bold">{grn.invoiceNumber}</span>
                            {'  '}
                            {formatDate(grn.invoiceDate)}
                        </div>
                        <div className="p-1.5">
                            <span className="font-medium">GRN Date: </span>
                            <span className="font-bold">{formatDate(grn.grnDate)}</span>
                        </div>
                    </div>

                    {/* Section headers */}
                    <div className="grid grid-cols-[repeat(9,1fr)_repeat(5,1fr)] border-b border-gray-900 font-bold text-center">
                        <div className="col-span-9 border-r border-gray-900 py-1 italic">STORES</div>
                        <div className="col-span-5 py-1 italic">INCOMING QUALITY</div>
                    </div>

                    {/* Table header */}
                    <div className="grid grid-cols-[40px_1fr_1fr_1fr_70px_60px_80px_80px_1fr_70px_80px_80px_1.2fr_1fr_1fr] font-bold text-center border-b border-gray-900">
                        {[
                            'SI No', 'Manufacturer Name', 'Part No.', 'Description', 'Invoice Qty', 'UOM',
                            'Qty Received', 'Stores Person', 'IIR NO', 'Qty Accepted', 'Qty Rejected',
                            'Reason for Rejection', 'IQC Signature', 'Remarks',
                        ].map((h, i) => (
                            <div key={i} className="border-r border-gray-900 last:border-r-0 p-1">{h}</div>
                        ))}
                    </div>

                    {/* Table rows */}
                    {rows.map((item, idx) => (
                        <div
                            key={item?.id || idx}
                            className="grid grid-cols-[40px_1fr_1fr_1fr_70px_60px_80px_80px_1fr_70px_80px_80px_1.2fr_1fr_1fr] border-b border-gray-900 min-h-[36px]"
                        >
                            <div className="border-r border-gray-900 p-1">{item ? idx + 1 : ''}</div>
                            <div className="border-r border-gray-900 p-1">{item?.spareName || ''}</div>
                            <div className="border-r border-gray-900 p-1">{item?.spareCode || ''}</div>
                            <div className="border-r border-gray-900 p-1"></div>
                            <div className="border-r border-gray-900 p-1">{item?.qty ?? ''}</div>
                            <div className="border-r border-gray-900 p-1">{item?.unit?.unit_name || ''}</div>
                            <div className="border-r border-gray-900 p-1">{item?.qtyReceived ?? ''}</div>
                            <div className="border-r border-gray-900 p-1"></div>
                            <div className="border-r border-gray-900 p-1"></div>
                            <div className="border-r border-gray-900 p-1"></div>
                            <div className="border-r border-gray-900 p-1"></div>
                            <div className="border-r border-gray-900 p-1"></div>
                            <div className="border-r border-gray-900 p-1"></div>
                            <div className="p-1"></div>
                        </div>
                    ))}

                    {/* Footer signature blocks */}
                    <div className="grid grid-cols-3 border-b border-gray-900 font-bold text-center">
                        <div className="border-r border-gray-900 py-1">STORES</div>
                        <div className="border-r border-gray-900 py-1">QUALITY</div>
                        <div className="py-1">ACCOUNTS</div>
                    </div>
                    <div className="grid grid-cols-3 border-b border-gray-900 min-h-[40px]">
                        <div className="border-r border-gray-900"></div>
                        <div className="border-r border-gray-900"></div>
                        <div></div>
                    </div>

                    <div className="p-1.5 text-[10px]">
                        FORMAT NUMBER: NWHT-STR-F01 REV 00 dt: {formatDate(new Date().toISOString())}
                    </div>
                </div>

                {/* Traceability */}
                {/* <div className="mt-3 text-xs">
                    <span className="font-bold">Traceability</span>
                    <div className="mt-1">
                        {grn.items.map((item) => {
                            const trace = getTraceabilityForItem(item.id);
                            return trace ? (
                                <div key={item.id}>
                                    <span className="font-medium">{item.spareName}: </span>
                                    {trace}
                                </div>
                            ) : null;
                        })}
                    </div>
                </div> */}

                {grn.breakdown?.length > 0 && (
                    <div className="mt-4 text-xs">
                        <span className="font-bold">Quantity Breakdown</span>
                        <table className="w-full border-collapse border border-gray-300 mt-1">
                            <thead className="bg-gray-100">
                                <tr>
                                    <th className="border border-gray-300 p-1 text-left">Spare</th>
                                    {/* <th className="border border-gray-300 p-1 text-left">Note</th> */}
                                    <th className="border border-gray-300 p-1 text-left">Quantity</th>
                                    <th className="border border-gray-300 p-1 text-left">Traceability</th>
                                </tr>
                            </thead>
                            <tbody>
                                {grn.breakdown.map((b, i) => {
                                    const spare = grn.items.find((it) => it.id === b.productId);
                                    return (
                                        <tr key={i}>
                                            <td className="border border-gray-300 p-1">{spare?.spareName}</td>
                                            {/* <td className="border border-gray-300 p-1">{b.note}</td> */}
                                            <td className="border border-gray-300 p-1">{b.quantity}</td>
                                            <td className="border border-gray-300 p-1">{b.traceability}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ViewSpareGrn;