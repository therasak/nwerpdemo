import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { useSelector } from "react-redux";
import type { RootState } from "@store/index";
import Constants from "@constants/api";
import { useReactToPrint } from "react-to-print";
import useDateFormatter from "@hooks/useDateFormatter";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";

interface PageFormat {
    _id: string;
    moduleName: string;
    formatNo: string;
    formatDate: string;
    createdAt: string;
    isActive: boolean;
}

const ViewSaleOrder: React.FC = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const componentRef = useRef<HTMLDivElement>(null);

    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector(
        (state: RootState) => state.systemSettings,
    );

    const [saleOrderdata, setSaleOrderData] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [pageFormat, setPageFormat] = useState<PageFormat>();

    const { formatDate } = useDateFormatter();
    const { format } = useCurrencyFormatter();

    useEffect(() => {
        const fetchSaleOrder = async () => {
            try {
                setLoading(true);
                const res = await axios.get(
                    `${Constants.FETCH_VIEW_SALEORDER_URL}/${id}`,
                    { headers: { Authorization: `Bearer ${token}` } }
                );
                setSaleOrderData(res.data.data);
            } finally {
                setLoading(false);
            }
        }

        if (id && token) fetchSaleOrder();
    }, [id, token]);

    useEffect(() => {
        const fetchPageFormat = async () => {
            try {
                const res = await axios.get(
                    `${Constants.GET_FORMAT_BY_MODULE_URL}/SALE ORDER`,
                    { headers: { Authorization: `Bearer ${token}` } }
                );
                setPageFormat(res.data.data);
            } catch (error) {
                console.error("Error fetching page format:", error);
            }
        };

        if (token) fetchPageFormat();
    }, [token]);

    const handlePrint = useReactToPrint({
        contentRef: componentRef,
        documentTitle: "Sale Order",
        pageStyle: `
                @page { size: A4; margin: 10mm; font-weight: 600; }
                body { -webkit-print-color-adjust: exact; }
            `,
    });

    if (loading || !saleOrderdata) {
        return (
            <div className="flex justify-center items-center h-64">
                <LoaderSpinner />
            </div>
        );
    }

    return (
        <>
            {/* ACTION BUTTONS */}
            <div className="flex justify-end gap-2 mb-2">
                <button
                    onClick={handlePrint}
                    className="bg-purple-600 text-white px-3 py-1 rounded"
                >
                    Print / Save PDF
                </button>
                <button
                    onClick={() => navigate("/admin/sale-order")}
                    className="bg-gray-200 px-3 py-1 rounded"
                >
                    Back
                </button>
            </div>
            {/* Print Area */}
            <div ref={componentRef} className="text-[11px] text-black">

                {/* ================= HEADER ================= */}
                <div className="border border-black">
                    <div className="grid grid-cols-3">
                        {/* LEFT */}
                        <div className="col-span-2 p-2">
                            <p className="font-bold text-lg">Customer code : {saleOrderdata?.billTo?.code}</p>
                            {/* <p className="font-bold text-sm">{saleOrderdata?.billTo?.name}</p>
                            <p>{saleOrderdata?.billTo?.billingAddress?.addressLine1}, {saleOrderdata?.billTo?.billingAddress?.addressLine2} {saleOrderdata?.billTo?.billingAddress?.city}</p>
                            <p>{saleOrderdata?.billTo?.billingAddress?.state}, {saleOrderdata?.billTo?.billingAddress?.pincode}</p>
                            <p>Tel: {saleOrderdata?.billTo?.phone}</p>
                            <p>GSTIN: {saleOrderdata?.billTo?.gst}</p> */}
                        </div>

                        {/* RIGHT */}
                        <div className="border-l border-black">
                            <img
                                src={saleOrderdata?.billTo?.image}
                                alt="Bill to"
                                className="font-bold text-lg p-2 w-30 h-10 object-cover rounded-full mx-auto"
                            />
                            <div className="grid grid-cols-2 mt-2 text-xs border-t border-black">
                                <span className="font-semibold border-r border-b p-2">PO No</span>
                                <span className="border-b p-2">{saleOrderdata.poNumber}</span>
                                <span className="font-semibold border-r p-2">PO Date</span>
                                <span className="p-2">{saleOrderdata.poDate ? formatDate(saleOrderdata.poDate, systemSettings?.dateFormat.format || 'd-m-Y') : ""}</span>
                            </div>
                        </div>
                    </div>

                </div>

                {/* ================= SUPPLIER ================= */}
                <div className="grid grid-cols-2 border border-black border-t-0">
                    <div className="p-2 border-r border-black">
                        <p className="font-semibold">SUPPLIER:</p>
                        <p className="font-bold uppercase">{systemSettings?.company.companyName}</p>
                        <p>{systemSettings?.company.address}</p>
                        <p>{systemSettings?.company.phone}</p>
                    </div>

                    <div className="grid grid-cols-2 border-black">
                        <div className="border-r border-b">
                            <span className="font-semibold p-1">Indent Number/Date: </span>
                            <p className="p-1">{saleOrderdata.indentNumber || ""}</p>
                        </div>
                        <div className="border-r border-b">
                            <span className="font-semibold p-1">Department: </span>
                            <p className="p-1">{saleOrderdata.department || ""}</p>
                        </div>
                        <div className="border-r border-b">
                            <span className="font-semibold p-1">Your Ref: </span>
                            <p className="p-1">{saleOrderdata.yourRef || ""}</p>
                        </div>
                        <div className="border-r border-b">
                            <span className="font-semibold p-1">Our Ref: </span>
                            <p className="p-1">{saleOrderdata.ourRef || ""}</p>
                        </div>
                        <span className="font-semibold border-r p-1">Currency: {saleOrderdata.currency.code}</span>
                        <span className="font-semibold border-r p-1">Validity: {saleOrderdata.validity ? formatDate(saleOrderdata.validity, systemSettings?.dateFormat.format || "d-m-Y") : ""}</span>
                    </div>
                </div>

                <p className="text-center font-bold border border-black py-1">
                    PURCHASE DETAILS
                </p>

                {/* ================= ITEMS TABLE ================= */}
                <table className="w-full border-collapse border border-black border-t-0">
                    <thead>
                        <tr className="font-semibold">
                            <th className="border border-black p-1 w-16">S.No</th>
                            <th className="border border-black p-1 w-24">Items</th>
                            <th className="border border-black p-1">Description</th>
                            <th className="border border-black p-1 w-20">HSN Code</th>
                            <th className="border border-black p-1">Tax %</th>
                            <th className="border border-black p-1 w-20">Quantity UOM</th>
                            <th className="border border-black p-1 w-20">Unit Price PER</th>
                            <th className="border border-black p-1">Amount</th>
                        </tr>
                    </thead>

                    <tbody>
                        {saleOrderdata.items.map((item: any, i: number) => (
                            <tr key={i}>
                                <td className="border border-black p-1 text-center">{i + 1}</td>
                                <td className="border border-black p-1">{item.code}</td>
                                <td className="border border-black p-1">{item.description}</td>
                                <td className="border border-black p-1 text-center">{item.hsn_number}</td>
                                <td className="border border-black p-1 text-center">{item.taxGroupDetails?.totalRate || 0}%</td>
                                <td className="border border-black p-1 text-center">{item.qty} {item.unit}</td>
                                <td className="border border-black p-1 text-right">{saleOrderdata.currency.symbol}{format(item.rate)}</td>
                                <td className="border border-black p-1 text-right">{saleOrderdata.currency.symbol}{format(Number(item.qty || 0) * Number(item.rate || 0))}</td>
                            </tr>
                        ))}
                    </tbody>
                    <tfoot>
                        <tr>
                            <td className="h-32 ">&nbsp;</td>
                        </tr>
                        <tr>
                            <td className="border border-black p-1" colSpan={2}>
                                <p className="font-semibold">Remarks:</p>
                            </td>
                            <td className="border border-black p-1" colSpan={8} >
                                <p className="font-semibold">{saleOrderdata.remark || ''}</p>
                            </td>
                        </tr>
                        <tr className="border border-black">
                            <td className="p-1" colSpan={2}>
                                <p className="font-semibold">Payment Terms</p>
                            </td>
                            <td className="p-1" colSpan={8} >
                                <p className="font-semibold"> : {saleOrderdata.paymentTerms || ''}</p>
                            </td>
                        </tr>
                        <tr className="border border-black">
                            <td className="p-1" colSpan={2}>
                                <p className="font-semibold">Incoterms</p>
                            </td>
                            <td className="p-1" colSpan={8} >
                                <p className="font-semibold"> : {saleOrderdata.incoterms || ''}</p>
                            </td>
                        </tr>
                        <tr className="border border-black">
                            <td className="p-1" colSpan={2}>
                                <p className="font-semibold">Place of Delivery</p>
                            </td>
                            <td className="p-1" colSpan={8} >
                                <p className="font-semibold"> : {saleOrderdata.placeOfDelivery || ''}</p>
                            </td>
                        </tr>
                    </tfoot>
                </table>

                {/* ================= FOOTER ================= */}
                <div className="grid grid-cols-2 border border-black border-t-0">
                    {/* TERMS */}
                    <div className="p-2 border-r border-black text-xs">
                        <p className="font-semibold">* Terms & Conditions</p>
                        <pre className="pl-4">
                            {saleOrderdata.termsAndConditions || 'No terms and conditions provided.'}
                        </pre>
                    </div>

                    {/* TOTALS */}
                    <div className="p-2 text-xs">
                        <div className="flex justify-between">
                            <span>Total</span>
                            <span>
                                {format(saleOrderdata.subTotal)} {saleOrderdata.currency.code}
                            </span>
                        </div>
                        <div className="flex justify-between">
                            <span>Amortization</span>
                            <span>
                                {format(saleOrderdata?.amortization)} {saleOrderdata.currency.code}
                            </span>
                        </div>
                        <div className="flex justify-between">
                            <span>Freight</span>
                            <span>
                                {format(saleOrderdata?.freight)} {saleOrderdata.currency.code}
                            </span>
                        </div>

                        {/* Dynamic Tax Breakdown */}
                        {saleOrderdata.taxBreakdown &&
                            Object.keys(saleOrderdata.taxBreakdown).length > 0 ? (
                            Object.entries(saleOrderdata.taxBreakdown).map(([taxName, amount]) => (
                                <div className="flex justify-between" key={taxName}>
                                    <span>{taxName}</span>
                                    <span>
                                        {format(Number(amount))} {saleOrderdata.currency.code}
                                    </span>
                                </div>
                            ))
                        ) : (
                            // If no breakdown exists, fallback to totalTax (like GST case)
                            saleOrderdata.totalTax > 0 && (
                                <div className="flex justify-between">
                                    <span>
                                        {saleOrderdata.items?.[0]?.taxGroupDetails?.name || "Tax"}
                                    </span>
                                    <span>
                                        {format(saleOrderdata.totalTax)} {saleOrderdata.currency.code}
                                    </span>
                                </div>
                            )
                        )}

                        <div className="flex justify-between font-bold border-t border-black mt-1 pt-1">
                            <span>Grand Total</span>
                            <span>
                                {format(saleOrderdata.grandTotal)} {saleOrderdata.currency.code}
                            </span>
                        </div>
                    </div>

                </div>

                {/* ================= SIGNATURE ================= */}
                <div className="grid grid-cols-3 text-center text-xs border border-black border-t-0">
                    <p className="border-r border-b border-black p-1 font-semibold">Purchase Dept</p>
                    <p className="border-r border-b border-black p-1 font-semibold">Purchase Head</p>
                    <p className="border-r border-b border-black p-1 font-semibold">Director</p>
                    <p className="border-r border-black h-14">&nbsp;</p>
                    <p className="border-r border-black h-14">&nbsp;</p>
                    <p className="border-r border-black h-14">&nbsp;</p>
                    <p className="border-r border-t border-black p-1 font-semibold">Authorized Signatory</p>
                    <p className="border-r border-t border-black p-1 font-semibold">Authorized Signatory</p>
                    <p className="border-r border-t border-black p-1 font-semibold">Authorized Signatory</p>
                </div>

                <div className="text-[10px] border border-black font-bold">
                    <p className="pl-2 py-0.5">
                        FORMAT NUMBER: {pageFormat?.formatNo} dt:{" "}
                        {pageFormat?.formatDate
                            ? new Date(pageFormat.formatDate).toLocaleDateString("en-GB")
                            : ""}
                    </p>
                </div>

            </div>

        </>
    );
};

export default ViewSaleOrder;
