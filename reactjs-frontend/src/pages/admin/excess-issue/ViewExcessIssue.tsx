import type { FC } from "react";
import { useEffect, useRef, useState } from "react";
import type { RootState } from "@store/index";
import { useSelector } from "react-redux";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import Constants from "@constants/api";
// import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import { useReactToPrint } from "react-to-print";
import useDateFormatter from "@hooks/useDateFormatter";

interface Row {
    woDate: string;
    productId: string;
    partDescription: string;
    partNumber: string;
    customerId: string;
    customerName: string;
    mrinId: string;
    shopOrderNo: string;
    uom: string;
    requiredQty: number;
    issueQty: number;
    price: number;
    totalValue: number;
    grnNo: string;
    issueDate: string;
    remarks: string;
    operatorCode: string;
}

interface PageFormat {
    _id: string;
    moduleName: string;
    formatNo: string;
    formatDate: string;
    createdAt: string;
    isActive: boolean;
}

const ViewExcessIssue: FC = () => {
    const navigate = useNavigate();
    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    // const { format } = useCurrencyFormatter();
    const { formatDate } = useDateFormatter();

    const { id } = useParams();
    const componentRef = useRef<HTMLDivElement>(null);

    const [rows, setRows] = useState<Row[]>([]);
    const grandTotal = rows.reduce((sum, row) => sum + Number(row.totalValue || 0), 0);

    const [einDate, setEinDate] = useState("");
    const [einNumber, setEinNumber] = useState("");
    const [pageFormat, setPageFormat] = useState<PageFormat>();

    useEffect(() => {
        if (id) {
            fetchEIN();
        }
        if (id) {
            fetchPageFormat();
        }
    }, [id]);

    const fetchEIN = async () => {
        try {
            const response = await axios.get(
                `${Constants.VIEW_EIN_URL}/${id}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            const ein = response.data.data;

            setEinDate(ein.einDate ? ein.einDate.split("T")[0] : "");
            setEinNumber(ein.einNumber || "");

            setRows(ein.items);

        } catch (error) {
            console.error("Error fetching EIN:", error);
        }
    };

    const fetchPageFormat = async () => {
        try {
            const res = await axios.get(
                `${Constants.GET_FORMAT_BY_MODULE_URL}/EXCESS ISSUE`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );
            setPageFormat(res.data.data);
        } catch (error) {
            console.error("Error fetching page format:", error);
        }
    };

    const handlePrint = useReactToPrint({
        contentRef: componentRef,
        documentTitle: "Excess Issue Note",
        pageStyle: `
            @page { size: A4 landscape; margin: 10mm; }
            body { -webkit-print-color-adjust: exact; }
        `,
    });

    const handleCancel = () => {
        navigate('/admin/excess-issues');
    };

    return (
        <div className="space-y-4">

            <div ref={componentRef} className="border border-collapse">

                {/* Header */}
                <div className="flex justify-between items-center">
                    <div>
                        {systemSettings?.company.siteLogo && (
                            <img
                                src={systemSettings.company.siteLogo}
                                alt="Company Logo"
                                className="w-44 h-auto pl-4"
                            />
                        )}
                    </div>

                    <h1 className="text-xl font-bold">EXCESS ISSUE NOTE</h1>

                    <div className="border-l text-sm">
                        <div className="p-2">
                            <span className="font-semibold">EIN NO: </span>
                            {einNumber}
                        </div>
                        <div className="p-2 border-t">
                            <span className="font-semibold">DATE: </span>
                            {formatDate(einDate, systemSettings?.dateFormat.format || 'd-m-Y')}
                        </div>
                    </div>
                </div>

                <div className="border-t">&nbsp;</div>

                {/* Table */}
                <div className="overflow-x-auto">
                    <table className="w-full border text-[10px]">
                        <thead className="bg-gray-100">
                            <tr className="uppercase text-center">
                                {/* <td className="border font-bold p-2">#</td> */}
                                <td className="border font-bold p-2">W/O Date</td>
                                <td className="border font-bold p-2">Part Description</td>
                                <td className="border font-bold p-2">Part Number</td>
                                <td className="border font-bold p-2">Customer Name</td>
                                <td className="border font-bold p-2">Shop Order</td>
                                <td className="border font-bold p-2">UOM</td>
                                <td className="border font-bold p-2">Required Qty</td>
                                <td className="border font-bold p-2">Issued Qty</td>
                                <td className="border font-bold p-2">Price</td>
                                <td className="border font-bold p-2">Total Value</td>
                                <td className="border font-bold p-2">GRN No</td>
                                <td className="border font-bold p-2">Issue Date</td>
                                <td className="border font-bold p-2">Remarks</td>
                                <td className="border font-bold p-2">Operator Code</td>
                            </tr>
                        </thead>

                        <tbody className="text-xs">
                            {rows.map((row, index) => (
                                <tr key={index}>
                                    {/* <td className="border p-2 text-center">{index + 1}</td> */}
                                    <td className="border p-2">{formatDate(row.woDate, systemSettings?.dateFormat.format || 'd-m-Y')}</td>
                                    <td className="border p-2 w-32">{row.partDescription}</td>
                                    <td className="border p-2">{row.partNumber}</td>
                                    <td className="border p-2 w-20">{row.customerName}</td>
                                    <td className="border p-2 w-16">{row.shopOrderNo}</td>
                                    <td className="border p-2 text-center w-16">{row.uom}</td>
                                    <td className="border p-2 text-right w-16">{row.requiredQty}</td>
                                    <td className="border p-2 text-right w-14">{row.issueQty}</td>
                                    <td className="border p-2 text-right">{row.price}</td>
                                    <td className="border p-2 text-center font-semibold w-16">
                                        {/* {format(row.totalValue)} */}
                                        {row.totalValue.toFixed(2)}
                                    </td>
                                    <td className="border p-2 w-16">{row?.grnNo}</td>
                                    <td className="border p-2">{row.issueDate ? formatDate(row.issueDate, systemSettings?.dateFormat.format || 'd-m-Y') : ""}</td>
                                    <td className="border p-2">{row.remarks}</td>
                                    <td className="border p-2 w-16">{row.operatorCode}</td>
                                </tr>
                            ))}

                            <tr className="font-bold bg-gray-100">
                                <td className="border p-2"></td>
                                <td className="border p-2"></td>
                                <td className="border p-2"></td>
                                <td className="border p-2"></td>
                                <td className="border p-2"></td>
                                <td className="border p-2"></td>
                                <td className="border p-2"></td>
                                <td className="border p-2"></td>
                                <td className="border p-2 text-right">
                                    TOTAL
                                </td>
                                <td className="border p-2 text-center">
                                    {grandTotal.toFixed(2)}
                                </td>
                                <td className="border p-2"></td>
                                <td className="border p-2"></td>
                                <td className="border p-2"></td>
                                <td className="border p-2"></td>
                            </tr>

                            {Array.from({
                                length: Math.max(0, 7 - rows.length),
                            }).map((_, i) => (
                                <tr key={`empty-${i}`}>
                                    <td className="border p-2">&nbsp;</td>
                                    <td className="border p-2">&nbsp;</td>
                                    <td className="border p-2">&nbsp;</td>
                                    <td className="border p-2">&nbsp;</td>
                                    <td className="border p-2">&nbsp;</td>
                                    <td className="border p-2">&nbsp;</td>
                                    <td className="border p-2">&nbsp;</td>
                                    <td className="border p-2">&nbsp;</td>

                                    <td className="border p-2">&nbsp;</td>
                                    <td className="border p-2">&nbsp;</td>
                                    <td className="border p-2">&nbsp;</td>
                                    <td className="border p-2">&nbsp;</td>
                                    <td className="border p-2">&nbsp;</td>
                                    <td className="border p-2">&nbsp;</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Footer */}
                <div className="grid grid-cols-4 gap-6 mt-10 text-center font-semibold">
                    <p className="border-t py-2">Prepared By</p>
                    <p className="border-t py-2">Issued By</p>
                    <p className="border-t py-2">Reviewed By</p>
                    <p className="border-t py-2">Approved By</p>
                </div>

                <div className='border text-[10px] font-bold'>
                    <p className='pl-2 py-0.5'>
                        FORMAT NUMBER: {pageFormat?.formatNo} dt:{" "}
                        {pageFormat?.formatDate
                            ? new Date(pageFormat.formatDate).toLocaleDateString("en-GB")
                            : ""}
                    </p>
                </div>
            </div>

            {/* Action Buttons */}
            <div className="flex justify-end gap-3 mt-6">
                <button
                    onClick={handleCancel}
                    className="px-5 py-1 rounded-md border border-gray-400 text-gray-600 hover:bg-gray-100"
                >
                    Back
                </button>
                <button
                    onClick={handlePrint}
                    className="bg-purple-600 text-white px-3 py-1 rounded"
                >
                    Print / Save PDF
                </button>
            </div>
        </div>
    );
};

export default ViewExcessIssue;