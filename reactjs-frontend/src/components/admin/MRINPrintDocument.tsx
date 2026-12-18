import type {RootState} from '@store/index';
import {forwardRef} from 'react';
import {useSelector} from 'react-redux';
import type {MRINPageFormat, MRINUpdatedUsers, MRINUser} from '@hooks/useMRINPrint';

export interface MRINPrintHeader {
    customerCode?: string;
    partNumber?: string;
    partDescription?: string;
    mrinNumber?: string | number;
    shopOrderQty?: number;
    poNumber?: string;
    poQty?: number;
}

export interface MRINPrintItem {
    id: string;
    partNumber?: string;
    partDescription?: string;
    color?: string;
    uom?: string;
    bom: number;
    requiredQty: number;
    wip?: number;
    issuedQty: number;
    excessQty: number;
    grnNo?: string;
    grnDetails?: {grnNumber?: string}[];
    issuedDate?: string;
    traceability?: string;
    traceabilityArray?: string[];
}

const userName = (user?: MRINUser | null) =>
    `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || 'N/A';

// yyyy-mm-dd (or ISO) -> dd/mm/yyyy
const formatIssuedDate = (value?: string) => {
    if (!value) return '';
    const [year, month, day] = value.slice(0, 10).split('-');
    return year && month && day ? `${day}/${month}/${year}` : value;
};

export const MRINSignatureBlock = ({updatedUsers, showTdo}: {updatedUsers?: MRINUpdatedUsers | null; showTdo: boolean}) => {
    const columns = [
        {label: 'Raised', user: updatedUsers?.raisedBy},
        {label: 'Issued', user: updatedUsers?.issuedBy},
        {label: 'Received', user: updatedUsers?.receivedBy},
        ...(showTdo ? [{label: 'TDO Accept', user: updatedUsers?.tdoBy}] : []),
        {label: 'Approved', user: updatedUsers?.approvedBy},
    ];
    const lastIndex = columns.length - 1;

    return (
        <div className={`grid ${showTdo ? 'grid-cols-5' : 'grid-cols-4'} border border-black overflow-hidden text-sm`}>
            {columns.map(({label}, index) => (
                <div
                    key={label}
                    className={`px-4 py-3 font-semibold text-gray-700 bg-gray-50 text-center ${index < lastIndex ? 'border-r border-black' : ''}`}
                >
                    {label}
                </div>
            ))}
            {columns.map(({label, user}, index) => (
                <div
                    key={`${label}-user`}
                    className={`px-4 py-3 border-t border-black text-center ${index < lastIndex ? 'border-r' : ''}`}
                >
                    {userName(user)}
                </div>
            ))}
        </div>
    );
};

interface MRINPrintDocumentProps {
    header: MRINPrintHeader;
    items: MRINPrintItem[];
    updatedUsers?: MRINUpdatedUsers | null;
    showTdo: boolean;
    pageFormat?: MRINPageFormat;
}

const MRINPrintDocument = forwardRef<HTMLDivElement, MRINPrintDocumentProps>(
    ({header, items, updatedUsers, showTdo, pageFormat}, ref) => {
        const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);

        return (
            <div ref={ref}>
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
                        <div className="border-b text-[10px] px-0.5">{header.customerCode || '-'}</div>
                        <div className="border-b text-[10px] px-0.5">{header.partNumber || '-'}</div>
                        <div className="border-b text-[10px] px-0.5">{header.partDescription || '-'}</div>
                        <div className="border-b text-[10px] px-0.5">{header.mrinNumber || '-'}</div>
                        <div className="border-b text-[10px] px-0.5">{header.shopOrderQty ?? '-'}</div>
                        <div className="border-b text-[10px] px-0.5">{header.poNumber || '-'}</div>
                        <div className="text-[10px] px-0.5">{header.poQty ?? '-'}</div>
                    </div>
                </div>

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
                            <th className="border p-2 text-xs font-medium text-left">ISSUED QTY</th>
                            <th className="border p-2 text-xs font-medium text-left">EXCESS QTY</th>
                            <th className="border p-2 text-xs font-medium text-left">GRN No/PGRN No</th>
                            <th className="border p-2 text-xs font-medium text-left">ISSUED DATE</th>
                            <th className="border p-2 text-xs font-medium text-left">LOT TRACEABILITY</th>
                        </tr>
                    </thead>
                    <tbody>
                        {items.map((item) => {
                            const excessQty = Number(item.excessQty || 0);
                            const grnNo = item.grnNo || item.grnDetails?.map(d => d.grnNumber).filter(Boolean).join(', ');
                            const traceability = item.traceabilityArray?.length
                                ? item.traceabilityArray.join(', ')
                                : item.traceability;

                            return (
                                <tr key={item.id}>
                                    <td className="border p-2 text-xs">{item.partNumber}</td>
                                    <td className="border p-2 text-xs wrap-break-words">{item.partDescription}</td>
                                    <td className="border p-2 text-xs">{item.color}</td>
                                    <td className="border p-2 text-xs">{item.uom}</td>
                                    <td className="border p-2 text-xs">{item.bom}</td>
                                    <td className="border p-2 text-xs text-center">{item.requiredQty}</td>
                                    <td className="border p-2 text-xs text-center">{item.wip || 0}</td>
                                    <td className="border p-2 text-xs text-center">{item.issuedQty || 0}</td>
                                    <td className={`border p-2 text-xs text-center ${excessQty > 0 ? 'font-semibold text-orange-600' : ''}`}>
                                        {excessQty.toFixed(4)}
                                    </td>
                                    <td className="border p-2 text-xs text-center">{grnNo || '-'}</td>
                                    <td className="border p-2 text-xs text-center">{formatIssuedDate(item.issuedDate)}</td>
                                    <td className="border p-2 text-xs wrap-break-words">{traceability}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>

                <MRINSignatureBlock updatedUsers={updatedUsers} showTdo={showTdo} />

                <div className="border-b border-t border-x text-[10px] font-bold">
                    <p className="pl-2 py-0.5">
                        FORMAT NUMBER: {pageFormat?.formatNo} dt:{" "}
                        {pageFormat?.formatDate
                            ? new Date(pageFormat.formatDate).toLocaleDateString("en-GB")
                            : ""}
                    </p>
                </div>

                <style type="text/css">{`
    @media print {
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
        );
    }
);

MRINPrintDocument.displayName = 'MRINPrintDocument';

export default MRINPrintDocument;
