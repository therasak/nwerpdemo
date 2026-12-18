import {useEffect, useRef, useState} from "react";
import InvoiceTemplateA from "./InvoiceTemplateA";
import EwayBillTemplateA from "./EwayBillTemplateA";
import {useReactToPrint} from "react-to-print";
import {useNavigate, useParams} from "react-router-dom";
import Constants from "@constants/api";
import axios from "axios";
import {toast} from "react-toastify";
import type {InvoiceData} from "@models/invoice";
import type {EwayBillPrintDetails} from "@models/eway-bill";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import InvoiceTemplateB from "./InvoiceTemplateB";
import {useSelector} from "react-redux";
import type {RootState} from "@store/index";

const ViewInvoice: React.FC = () => {
    const {id: invoiceId} = useParams<{id: string}>()
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    const [isFetching, setIsFetching] = useState(true);
    const [invoiceDetails, setInvoiceDetails] = useState<InvoiceData | null>(null);
    const [ewayBillPrintDetails, setEwayBillPrintDetails] = useState<EwayBillPrintDetails | null>(null);

    useEffect(() => {
        const fetchInvoiceDetails = async () => {
            try {
                setIsFetching(true);
                const response = await axios.get(`${Constants.FETCH_INVOICE_DETAILS_NO_AUTH_URL}/${invoiceId}`);
                if (response.data.data) {
                    setInvoiceDetails(response.data.data);
                } else {
                    toast.error('Invoice not found.');
                }
            } catch (error: any) {
                console.error('Error fetching invoice details:', error);
                toast.error(error.response?.data?.message || 'Failed to load invoice details.');
            } finally {
                setIsFetching(false);
            }
        };

        // Fetched independently from the invoice itself -- a failure here
        // (e.g. the e-way bill lookup erroring out) must never block the
        // invoice from loading/printing; it should just be treated as "no
        // active e-way bill" with its own error surfaced separately.
        const fetchEwayBillDetails = async () => {
            try {
                const response = await axios.get(`${Constants.FETCH_EWAY_BILL_PRINT_DETAILS_BY_INVOICE_URL}/${invoiceId}`);
                setEwayBillPrintDetails(response.data.data ?? null);
            } catch (error: any) {
                console.error('Error fetching E-Way Bill details:', error);
                toast.error(error.response?.data?.message || 'Failed to load E-Way Bill details for this invoice.');
            }
        };

        if (invoiceId) {
            fetchInvoiceDetails();
            fetchEwayBillDetails();
        }
    }, [invoiceId]);

    const navigate = useNavigate();
    let template = Number(systemSettings?.invoiceTemplate.default_invoice_template || 1);
    if (template > 2) template = 1;
    const componentRef = useRef<HTMLDivElement>(null);

    const handlePrint = useReactToPrint({
        contentRef: componentRef,
        documentTitle: `${invoiceDetails?.invoiceNumber}`,
        pageStyle: `
    @page {
        size: A4 portrait;
           margin: 2mm 5mm 2mm 5mm;
    }

    @media print {
        html, body {
            width: 210mm;
            margin: 0;
            padding: 0;
        }

        [data-print-content] {
            display: block !important;
            width: 210mm;
        }

        /* Each invoice wrapper = exactly one A4 page */
        [data-print-content] > div {
            width: 210mm;
            height: 285mm;          /* 297mm - 10mm for margins */
            
            box-sizing: border-box;
            break-after: page;      /* force new page after each */
        }

                /* Prevent any element from breaking across pages */
                * {
                    -webkit-print-color-adjust: exact;
                    print-color-adjust: exact;
                    page-break-inside: avoid;
                }

                /* Kill margins/padding on the wrapper div */
                [data-print-content] > * {
                    margin: 0 !important;
                    max-width: 100% !important;
                    width: 210mm !important;
                    height: 297mm !important;
                   
                    box-sizing: border-box !important;
                }
            }
        `,
    });

    if (isFetching) {
        return (
            <div className="p-6 space-y-4 flex items-center justify-center h-screen">
                <LoaderSpinner />
            </div>
        );
    }

    const templates: Record<number, React.FC<{invoiceData: any, copyType?: string, ewayBillNumber?: string}>> = {
        1: InvoiceTemplateA,
        2: InvoiceTemplateB,
    };
    const SelectedTemplate = templates[template] || InvoiceTemplateA;

    const hasActiveEwayBill = ewayBillPrintDetails?.ewayBill?.status === 'ACT';
    const ewayBillNumber = ewayBillPrintDetails?.ewayBill?.ewayBillNumber;

    return (
        <>
            <div ref={componentRef} data-print-content>
                {invoiceDetails ? (
                    <>
                        <div style={{breakAfter: "page"}}>
                            <SelectedTemplate invoiceData={invoiceDetails} copyType="Original" ewayBillNumber={ewayBillNumber} />
                        </div>

                        {hasActiveEwayBill && ewayBillPrintDetails && (
                            <div style={{breakAfter: "page"}}>
                                <EwayBillTemplateA data={ewayBillPrintDetails} />
                            </div>
                        )}

                        <div style={{breakAfter: "page"}}>
                            <SelectedTemplate invoiceData={invoiceDetails} copyType="Duplicate" ewayBillNumber={ewayBillNumber} />
                        </div>

                        <div style={{breakAfter: "page"}}>
                            <SelectedTemplate invoiceData={invoiceDetails} copyType="Triplicate" ewayBillNumber={ewayBillNumber} />
                        </div>

                        <div style={{breakAfter: "page"}}>
                            <SelectedTemplate invoiceData={invoiceDetails} copyType="Extra Copy" ewayBillNumber={ewayBillNumber} />
                        </div>

                        <div>
                            <SelectedTemplate invoiceData={invoiceDetails} copyType="Extra Copy" ewayBillNumber={ewayBillNumber} />
                        </div>
                    </>
                ) : (
                    <p>Loading invoice…</p>
                )}
            </div>

            {/* Print Button */}
            <div className="flex p-12 font-sans text-gray-950 max-w-5xl mx-auto my-8">
                <button
                    onClick={handlePrint}
                    className="mr-4 bg-purple-600 hover:bg-gray-950 text-white px-4 py-2 rounded cursor-pointer"
                >
                    Print / Save as PDF
                </button>
                {/* Back Button */}
                <button
                    onClick={() => navigate("/admin/invoices")}
                    className="bg-gray-300 hover:bg-gray-400 text-gray-950 px-4 py-2 rounded cursor-pointer"
                >
                    Back
                </button>
            </div>
        </>
    );
};

export default ViewInvoice;