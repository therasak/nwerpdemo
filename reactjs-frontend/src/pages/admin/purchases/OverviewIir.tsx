import React, { useEffect, useState, useRef } from "react";
import { useSelector } from "react-redux";
import type { RootState } from "@store/index";
import axios from "axios";
import Constants from "@constants/api";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import FullPageLoader from "@components/admin/FullPageLoader";
import { useReactToPrint } from "react-to-print";
import useDateFormatter from "@hooks/useDateFormatter";
import { toast } from "react-toastify";

interface PageFormat {
    _id: string;
    moduleName: string;
    formatNo: string;
    formatDate: string;
    createdAt: string;
    isActive: boolean;
}

const ViewIIR: React.FC = () => {
    const navigate = useNavigate();
    const componentRef = useRef<HTMLDivElement>(null);
    const { id } = useParams();
    const [searchParams] = useSearchParams();
    const purchaseId = id || "";
    const itemId = searchParams.get("itemId") || "";

    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector(
        (state: RootState) => state.systemSettings,
    );

    const [purchaseData, setPurchaseData] = useState<any>(null);
    const [isFetching, setIsFetching] = useState(false);
    const [pageFormat, setPageFormat] = useState<PageFormat>();

    const { formatDate } = useDateFormatter();

    const symbolMap: any = {
        "+": "+",
        "-": "-",
        "+-": "±",
        "nominal": "N",
    };

    useEffect(() => {
        if (purchaseId) fetchPurchase();
        fetchPageFormat();
    }, [purchaseId]);

    const fetchPurchase = async () => {
        try {
            setIsFetching(true);
            const response = await axios.get(
                `${Constants.FETCH_VIEW_IIR_DETAILS_URL}/${purchaseId}?itemId=${itemId}`,
                { headers: { Authorization: `Bearer ${token}` } }
            );
            setPurchaseData(response.data.data);
        } catch (error: any) {
            toast.error("Failed to load IIR");
            navigate('/admin/iir');
        } finally {
            setIsFetching(false);
        }
    };

    const fetchPageFormat = async () => {
        try {
            setIsFetching(true);
            const res = await axios.get(
                `${Constants.GET_FORMAT_BY_MODULE_URL}/IIR`,
                { headers: { Authorization: `Bearer ${token}` } },
            );
            setPageFormat(res.data.data);
        } finally {
            setIsFetching(false);
        }
    };

    const handlePrint = useReactToPrint({
        contentRef: componentRef,
        documentTitle: "Incoming Inspection Report",
        pageStyle: `
            @page { size: A4 portrait; margin: 5mm; }
            body { -webkit-print-color-adjust: exact; }
        `,
    });

    if (!purchaseData) return <FullPageLoader />;

    const item = purchaseData.items?.[0];

    return (
        <>
            <div className="flex justify-end gap-3 mb-4">
                <button
                    onClick={handlePrint}
                    className="bg-purple-600 text-white px-3 py-1 rounded"
                >
                    Print / Save PDF
                </button>
                <button
                    onClick={() => navigate(-1)}
                    className="bg-gray-300 px-4 py-2 rounded"
                >
                    Back
                </button>
            </div>

            <div ref={componentRef} className="bg-white text-[11px] border border-black">

                {/* HEADER */}
                <div className="flex justify-between items-center p-0.5 border-b border-black bg-gray-100">
                    <img src={systemSettings?.company?.siteLogo} className="h-7" />
                    <h1 className="font-bold text-lg">
                        INCOMING INSPECTION REPORT
                    </h1>
                    <div />
                </div>

                {/* TOP DETAILS TABLE */}
                <table className="w-full border border-black">
                    <tbody>

                        <tr>
                            <td className="border border-black p-0.5">IIR No: </td>
                            <td className="border border-black p-0.5"><b>{purchaseData?.iir?.iirNumber}</b></td>
                            <td className="border border-black p-0.5">Date:</td>
                            <td className="border border-black p-0.5 font-bold">
                                {formatDate(purchaseData?.iir?.iirDate, systemSettings?.dateFormat.format || 'd-m-Y')}
                            </td>
                        </tr>

                        <tr>
                            <td className="border border-black p-0.5">Part Name: </td>
                            <td className="border border-black p-0.5"><b>{item?.name}</b></td>
                            <td className="border border-black p-0.5">Supplier</td>
                            <td className="border border-black p-0.5 font-bold capitalize">{purchaseData?.billTo?.supplier_name}</td>
                        </tr>

                        <tr>
                            <td className="border border-black p-0.5">Part No: </td>
                            <td className="border border-black p-0.5"><b>{item?.code}</b></td>
                            <td className="border border-black p-0.5">Invoice No / IDN No:</td>
                            <td className="border border-black p-0.5 font-bold">{purchaseData?.invoiceNumber}</td>
                        </tr>

                        <tr>
                            <td className="border border-black p-0.5">GRN No: <b>{purchaseData?.grnNumber}</b></td>
                            <td className="border border-black p-0.5">GRN Date: <b>{formatDate(purchaseData.grnDate, systemSettings?.dateFormat.format || 'd-m-Y')}</b></td>
                            <td className="border border-black p-0.5">Mfr Name</td>
                            <td className="border border-black p-0.5 font-bold">{item?.manufacturing_code}</td>
                        </tr>

                        <tr>
                            <td className="border border-black p-0.5">Lot Qty: <b>{item?.qty}</b></td>
                            <td className="border border-black p-0.5">UOM: <b>{item?.unit}</b></td>
                            <td className="border border-black p-0.5">Mfr Part No:</td>
                            <td className="border border-black p-0.5 font-bold">{item?.supplier_part_number}</td>
                        </tr>

                        <tr>
                            <td className="border border-black p-0.5 text-center">Variable Sample Qty</td>
                            <td className="border border-black p-0.5 text-center">Attribute Sample Qty</td>
                            <td className="border border-black p-0.5 text-center">Test Report Received</td>
                            <td className="border border-black p-0.5 text-center">ROHS Applicable</td>
                        </tr>

                        <tr>
                            <td className="border border-black p-0.5 text-center font-bold">
                                {purchaseData?.iir?.variableSample} {item?.unit}
                            </td>
                            <td className="border border-black p-0.5 text-center font-bold">
                                {purchaseData?.iir?.attributeSample} {item?.unit}
                            </td>
                            <td className="border border-black p-0.5 text-center font-bold capitalize">
                                {purchaseData?.iir?.testReportReceived}
                            </td>
                            <td className="border border-black p-0.5 text-center font-bold capitalize">
                                {purchaseData?.iir?.isRohsApplication}
                            </td>
                        </tr>

                    </tbody>
                </table>

                {/* VISUAL INSPECTION */}
                {item?.visual_inspection_paramters?.length > 0 && (
                    <>
                        <div className="text-center font-bold p-0.5 border border-black bg-gray-100">
                            VISUAL INSPECTION PARAMETERS
                        </div>

                        <table className="w-full border border-black">
                            <thead>
                                <tr>
                                    <th className="border border-black p-0.5">Parameter</th>
                                    <th className="border border-black p-0.5">Specification</th>
                                    <th className="border border-black p-0.5">Observation</th>
                                    <th className="border border-black p-0.5">Measurement Technique</th>
                                    <th className="border border-black p-0.5">Status</th>
                                    <th className="border border-black p-0.5">Remark</th>
                                </tr>
                            </thead>
                            <tbody>
                                {item.visual_inspection_paramters.map((param: any) => (
                                    <tr key={param.id}>
                                        <td className="border border-black p-0.5">{param.parameter_check}</td>
                                        <td className="border border-black p-0.5">{param.specification}</td>
                                        <td className="border border-black p-0.5 text-center font-bold uppercase">{param.observation}</td>
                                        <td className="border border-black p-0.5 text-center">{param.measurement_technique}</td>
                                        <td className="border border-black p-0.5 text-center font-bold capitalize">{param.status}</td>
                                        <td className="border border-black p-0.5 text-center">{param.remark}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </>
                )}

                {/* DIMENSIONAL CHECK */}
                {item?.dimentional_data?.length > 0 && (
                    <>
                        <div className="text-center font-bold p-0.5 border border-black bg-gray-100">
                            DIMENSIONAL CHECK (As per Drawing/BOM/Specification Sheet)
                        </div>

                        <table className="w-full border border-black">
                            <thead>
                                <tr>
                                    <th className="border border-black p-0.5 bg-gray-100" colSpan={2}>Inspection Parameter</th>
                                    {item.dimentional_data.map((d: any) => (
                                        <th key={d.id} className="border border-black p-0.5">
                                            {d.inspection_parameter}
                                        </th>
                                    ))}
                                    <th className="border border-black p-0.5 bg-gray-100" rowSpan={4}>Status</th>
                                </tr>
                                <tr>
                                    <th className="border border-black p-0.5 bg-gray-100" colSpan={2}>Specified Value</th>
                                    {item.dimentional_data.map((d: any) => (
                                        <th key={d.id} className="border border-black p-0.5">
                                            {d.specific_value}
                                        </th>
                                    ))}
                                </tr>
                                <tr>
                                    <th className="border border-black p-0.5 bg-gray-100" colSpan={2}>Tolerance Level</th>
                                    {item.dimentional_data.map((d: any) => (
                                        <th key={d.id} className="border border-black p-0.5">
                                            {symbolMap[d.value_type] || d.value_type} {d.tolerence_level}
                                        </th>
                                    ))}
                                </tr>
                                <tr>
                                    <th className="border border-black p-0.5 bg-gray-100">Unit</th>
                                    <th className="border border-black p-0.5 bg-gray-100">Cavity</th>
                                    {item.dimentional_data.map((d: any) => (
                                        <th key={d.id} className="border border-black p-0.5">
                                            {d.unit}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {purchaseData?.iir?.dimensionalSamples?.map((sample: any) => (
                                    <tr key={sample.sampleNumber}>
                                        <td className="border border-black p-0.5 text-center font-semibold">
                                            {sample.sampleNumber}
                                        </td>
                                        <td className="border border-black p-0.5 text-center">
                                            {sample.cavity || "—"}
                                        </td>
                                        {sample.measuredValues.map((val: any, index: number) => (
                                            <td key={index} className="border border-black p-0.5 text-center">
                                                {val}
                                            </td>
                                        ))}
                                        <td className="border border-black p-0.5 text-center font-bold capitalize">
                                            {sample.status}
                                        </td>
                                    </tr>
                                ))}
                                {purchaseData?.iir?.instruments?.length >= 0 && (
                                    <tr>
                                        <td className="border border-black p-0.5 text-center font-semibold bg-gray-100" colSpan={2}>
                                            Measurement Instrument Used
                                        </td>
                                        {purchaseData.iir.instruments.map((val: any, index: number) => (
                                            <td key={index} className="border border-black p-0.5 text-center">
                                                {val?.instrumentName || "—"}
                                            </td>
                                        ))}
                                        <td className="border border-black p-0.5"></td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </>
                )}

                {/* Sub-Assembly Section */}
                <table className="w-full border-2 border-black text-[10px] table-fixed">
                    <colgroup>
                        <col className="w-[20%]" />
                        <col className="w-[20%]" />
                        <col className="w-[20%]" />
                        <col className="w-[20%]" />
                        <col className="w-[20%]" /> {/* Remarks */}
                    </colgroup>

                    <tbody>

                        {/* Row 1 */}
                        <tr>
                            <td className="border border-black p-1 font-semibold bg-gray-50">INST No</td>
                            <td className="border border-black p-1 font-bold">
                                {purchaseData?.iir?.instNo || ""}
                            </td>

                            <td className="border border-black p-1 font-semibold bg-gray-50">
                                Sub-Assemblies Checked
                            </td>
                            <td className="border border-black p-1 font-bold capitalize">
                                {purchaseData?.iir?.subAssembliesChecked}
                            </td>

                            {/* Remarks */}
                            <td rowSpan={3} className="border border-black align-top">
                                <p className="font-semibold bg-gray-100 p-1 border-b border-black">
                                    Remarks if any
                                </p>
                                <p className="p-1">
                                    {purchaseData?.iir?.iirRemarks || "—"}
                                </p>
                            </td>
                        </tr>

                        {/* Row 2 */}
                        <tr>
                            <td className="border border-black p-1 font-semibold bg-gray-50">
                                Lot Status
                            </td>
                            <td className="border border-black p-1 font-bold capitalize">
                                {purchaseData?.iir?.lotStatus}
                            </td>

                            <td className="border border-black p-1 font-semibold bg-gray-50">
                                Sub-Assemblies Available
                            </td>
                            <td className="border border-black p-1 font-bold">
                                {purchaseData?.iir?.subAssembliesAvlb}
                            </td>
                        </tr>

                        {/* Row 3 */}
                        <tr>
                            <td className="border border-black p-1 font-semibold bg-gray-50">
                                Accepted Qty
                            </td>
                            <td className="border border-black p-1 font-bold">
                                {purchaseData?.iir?.acceptedQty}
                            </td>

                            <td className="border border-black p-1 font-semibold bg-gray-50">
                                Rejected Qty
                            </td>
                            <td className="border border-black p-1 font-bold">
                                {purchaseData?.iir?.rejectedQty}
                            </td>
                        </tr>

                        {/* Sign */}
                        <tr>
                            <th colSpan={5} className="border border-black p-0">
                                <div className="grid grid-cols-2">

                                    {/* Reviewed By */}
                                    <div className="border-r border-black">
                                        <div className="border-b border-black bg-gray-50 font-bold text-center py-1">
                                            Prepared By
                                        </div>

                                        <div className="mt-3 text-sm">{purchaseData?.iir?.preparedBy.name}</div>

                                        {/* Signature Space */}
                                        <div className="h-12"></div>
                                    </div>

                                    {/* Approved By */}
                                    <div>
                                        <div className="border-b border-black bg-gray-50 font-bold text-center py-1">
                                            Approved By
                                        </div>

                                        <div className="mt-3 text-sm">{purchaseData?.iir?.approvedBy?.name}</div>

                                        {/* Signature Space */}
                                        <div className="h-12"></div>
                                    </div>

                                </div>
                            </th>
                        </tr>

                        {/* Footer */}
                        <tr>
                            <td colSpan={5} className="text-[9px] text-left p-1">
                                <span>
                                    Note: {purchaseData?.iir?.note ||
                                        "If any material is approved under deviation get approval"}
                                </span>

                                <span className="pl-[10%]">
                                    FORMAT NUMBER: {pageFormat?.formatNo} dt:{" "}
                                    {pageFormat?.formatDate
                                        ? new Date(pageFormat.formatDate).toLocaleDateString("en-GB")
                                        : ""}
                                </span>
                            </td>
                        </tr>

                    </tbody>
                </table>

            </div>

            {isFetching && <FullPageLoader />}
        </>
    );
};

export default ViewIIR;
