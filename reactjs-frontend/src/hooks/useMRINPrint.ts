import type {RootState} from '@store/index';
import {useEffect, useRef, useState} from 'react';
import {useSelector} from 'react-redux';
import axios from 'axios';
import {useReactToPrint} from 'react-to-print';
import Constants from '@constants/api';

export interface MRINUser {
    firstName?: string;
    lastName?: string;
}

export interface MRINUpdatedUsers {
    raisedBy?: MRINUser | null;
    issuedBy?: MRINUser | null;
    receivedBy?: MRINUser | null;
    tdoBy?: MRINUser | null;
    approvedBy?: MRINUser | null;
}

export interface MRINPageFormat {
    formatNo: string;
    formatDate: string;
}

interface MRINTdoState {
    isApproved?: boolean;
    isTdo?: boolean;
    fromInsufficient?: boolean;
    updatedUsers?: {tdoBy?: unknown} | null;
}

// An MRIN goes to TDO when it is raised with insufficient stock (isApproved: false)
// and stays marked once TDO approves it (isTdo / fromInsufficient / tdoBy).
export const hasGoneThroughTdo = (mrin?: MRINTdoState | null) =>
    !!mrin && (mrin.isApproved === false || !!mrin.isTdo || !!mrin.fromInsufficient || !!mrin.updatedUsers?.tdoBy);

export const useMRINPageFormat = () => {
    const {token} = useSelector((state: RootState) => state.auth);
    const [pageFormat, setPageFormat] = useState<MRINPageFormat>();

    useEffect(() => {
        const fetchPageFormat = async () => {
            try {
                const res = await axios.get(
                    `${Constants.GET_FORMAT_BY_MODULE_URL}/MRIN`,
                    {headers: {Authorization: `Bearer ${token}`}}
                );
                setPageFormat(res.data.data);
            } catch (error) {
                console.error("Error fetching page format:", error);
            }
        };

        if (token) fetchPageFormat();
    }, [token]);

    return pageFormat;
};

export const useMRINPrint = () => {
    const printRef = useRef<HTMLDivElement>(null);
    const handlePrint = useReactToPrint({
        contentRef: printRef,
        documentTitle: "MRIN",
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

    return {printRef, handlePrint};
};
