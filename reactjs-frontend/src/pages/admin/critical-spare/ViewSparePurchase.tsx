import React, {useEffect, useState, useRef} from 'react';
import {useNavigate, useParams} from 'react-router-dom';
import axios from 'axios';
import {ArrowLeft} from 'lucide-react';
import {useSelector} from 'react-redux';
import type {RootState} from '@store/index';
import Constants from '@constants/api';
import FullPageLoader from '@components/admin/FullPageLoader';
import {useCurrencyFormatter} from '@hooks/useCurrencyFormatter';
import {useReactToPrint} from 'react-to-print';


interface SparePurchase {
    _id: string;
    orderNumber: string;
    orderDate: string;
    deliveryDate?: string;
    orderType: string;
    status: string;

    spareRequest?: {
        _id: string;
        req_number: string;
    } | null;

    currencyId?: {
        _id: string;
        name: string;
        code: string;
        symbol: string;
    };

    billFrom?: any;
    billTo?: any;

    shippingTo?: string;
    receiverName?: string;
    receiverPhone?: string;

    spares: SparePurchaseItem[];

    totalAmount?: number;
    amortization?: number;
    freight?: number;

    bank?: any;
    createdUser?: any;
}

interface SparePurchaseItem {
    _id?: string;
    spareId?: any;
    spareName?: string;
    spareCode?: string;
    description?: string;
    price?: number;
    unit?: any;
    qty?: number;
    amount?: number;
    tax?: any;
    taxValue?: number;
}

const ViewSparePurchase: React.FC = () => {
    const {id} = useParams<{id: string}>();
    const navigate = useNavigate();

    const {token} = useSelector((state: RootState) => state.auth);

    const {format} = useCurrencyFormatter();

    const [purchase, setPurchase] = useState<SparePurchase | null>(null);
    const [isFetching, setIsFetching] = useState(false);
    const componentRef = useRef<HTMLDivElement>(null);
    const handlePrint = useReactToPrint({
        contentRef: componentRef,
        documentTitle: "Spare Purchase",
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
        if (id) {
            fetchSparePurchase(id);
        }
    }, [id]);

    const fetchSparePurchase = async (purchaseId: string) => {
        try {
            setIsFetching(true);

            const response = await axios.get(
                `${Constants.SPARE_PURCHASE}/${purchaseId}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            if (response.data.success) {
                setPurchase(response.data.data);
            }
        } catch (error: any) {
            console.error('Error fetching spare purchase:', error);
        } finally {
            setIsFetching(false);
        }
    };

    const getName = (value: any) => {
        if (!value) return '-';

        if (typeof value === 'string') {
            return value;
        }

        return (
            value.name ||
            value.supplier_name ||
            value.companyName ||
            `${value.firstName || ''} ${value.lastName || ''}`.trim() ||
            '-'
        );
    };

    const getUnitName = (unit: any) => {
        if (!unit) return '-';

        if (typeof unit === 'string') {
            return unit;
        }

        return unit.unit_name || unit.short_name || unit.name || '-';
    };

    // const getTaxName = (tax: any) => {
    //     if (!tax) return '-';

    //     if (typeof tax === 'string') {
    //         return tax;
    //     }

    //     return tax.name || tax.tax_name || '-';
    // };

    const formatDate = (date?: string) => {
        if (!date) return '-';

        return new Date(date).toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
        });
    };

    if (isFetching) {
        return <FullPageLoader />;
    }

    if (!purchase) {
        return (
            <div className="p-6">
                <div className="bg-white border border-gray-200 rounded-lg p-6 text-center">
                    <p className="text-gray-500">
                        Spare purchase not found.
                    </p>

                    <button
                        type="button"
                        onClick={() =>
                            navigate('/admin/spare-purchase-list')
                        }
                        className="mt-4 px-4 py-2 bg-purple-600 text-white rounded-md"
                    >
                        Back to List
                    </button>
                </div>
            </div>
        );
    }

    const currencySymbol =
        purchase.currencyId?.symbol || '₹';

    return (
        <div className="min-h-screen bg-gray-50 p-4 md:p-6">

            {/* Header */}
            <div className="max-w-7xl mx-auto">

                <div className="flex items-center justify-between mb-5">

                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={() =>
                                navigate('/admin/spare-purchase-list')
                            }
                            className="p-2 rounded-md border border-gray-300 bg-white hover:bg-gray-50"
                        >
                            <ArrowLeft className="w-5 h-5" />
                        </button>

                        <div>
                            <h1 className="text-2xl font-bold text-gray-900">
                                Spare Purchase
                            </h1>

                            <p className="text-sm text-gray-500">
                                View purchase order details
                            </p>
                        </div>
                    </div>

                    <span
                        className={`px-3 py-1 rounded-full text-sm font-semibold ${purchase.status === 'Received'
                            ? 'bg-green-100 text-green-700'
                            : purchase.status === 'Confirmed'
                                ? 'bg-blue-100 text-blue-700'
                                : purchase.status === 'Cancelled'
                                    ? 'bg-red-100 text-red-700'
                                    : 'bg-yellow-100 text-yellow-700'
                            }`}
                    >
                        {purchase.status || 'Pending'}
                    </span>
                </div>

                <div ref={componentRef}>
                    {/* Purchase Information */}
                    <div className="bg-white border border-gray-200 rounded-lg p-5 mb-5" >

                        <h2 className="text-lg font-semibold text-gray-900 mb-4">
                            Purchase Information
                        </h2>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">

                            <div>
                                <p className="text-xs text-gray-500">
                                    Order ID
                                </p>
                                <p className="font-semibold text-gray-900 mt-1">
                                    {purchase.orderNumber || '-'}
                                </p>
                            </div>

                            <div>
                                <p className="text-xs text-gray-500">
                                    Order Date
                                </p>
                                <p className="font-semibold text-gray-900 mt-1">
                                    {formatDate(purchase.orderDate)}
                                </p>
                            </div>

                            <div>
                                <p className="text-xs text-gray-500">
                                    Delivery Date
                                </p>
                                <p className="font-semibold text-gray-900 mt-1">
                                    {formatDate(purchase.deliveryDate)}
                                </p>
                            </div>

                            <div>
                                <p className="text-xs text-gray-500">
                                    Order Type
                                </p>
                                <p className="font-semibold text-gray-900 mt-1">
                                    {purchase.orderType || '-'}
                                </p>
                            </div>

                            <div>
                                <p className="text-xs text-gray-500">
                                    Spare Request
                                </p>
                                <p className="font-semibold text-gray-900 mt-1">
                                    {purchase.spareRequest?.req_number || '-'}
                                </p>
                            </div>

                            <div>
                                <p className="text-xs text-gray-500">
                                    Currency
                                </p>
                                <p className="font-semibold text-gray-900 mt-1">
                                    {purchase.currencyId
                                        ? `${purchase.currencyId.name} (${purchase.currencyId.code})`
                                        : '-'}
                                </p>
                            </div>

                            <div>
                                <p className="text-xs text-gray-500">
                                    Created By
                                </p>
                                <p className="font-semibold text-gray-900 mt-1">
                                    {getName(purchase.createdUser)}
                                </p>
                            </div>

                            <div>
                                <p className="text-xs text-gray-500">
                                    Bank
                                </p>
                                <p className="font-semibold text-gray-900 mt-1">
                                    {getName(purchase.bank)}
                                </p>
                            </div>

                        </div>
                    </div>

                    {/* Billing */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-5">

                        <div className="bg-white border border-gray-200 rounded-lg p-5">

                            <h2 className="text-lg font-semibold text-gray-900 mb-4">
                                Bill From
                            </h2>

                            <div className="space-y-2">
                                <p className="font-semibold text-gray-900">
                                    {getName(purchase.billFrom)}
                                </p>

                                {purchase.billFrom?.email && (
                                    <p className="text-sm text-gray-600">
                                        {purchase.billFrom.email}
                                    </p>
                                )}

                                {purchase.billFrom?.phone && (
                                    <p className="text-sm text-gray-600">
                                        {purchase.billFrom.phone}
                                    </p>
                                )}

                                {purchase.billFrom?.address && (
                                    <p className="text-sm text-gray-600">
                                        {purchase.billFrom.address}
                                    </p>
                                )}
                            </div>

                        </div>

                        <div className="bg-white border border-gray-200 rounded-lg p-5">

                            <h2 className="text-lg font-semibold text-gray-900 mb-4">
                                Bill To
                            </h2>

                            <div className="space-y-2">
                                <p className="font-semibold text-gray-900">
                                    {getName(purchase.billTo)}
                                </p>

                                {purchase.billTo?.supplier_email && (
                                    <p className="text-sm text-gray-600">
                                        {purchase.billTo.supplier_email}
                                    </p>
                                )}

                                {purchase.billTo?.supplier_phone && (
                                    <p className="text-sm text-gray-600">
                                        {purchase.billTo.supplier_phone}
                                    </p>
                                )}

                                {purchase.billTo?.supplier_gst && (
                                    <p className="text-sm text-gray-600">
                                        GST: {purchase.billTo.supplier_gst}
                                    </p>
                                )}
                            </div>

                        </div>

                    </div>

                    {/* Shipping */}
                    <div className="bg-white border border-gray-200 rounded-lg p-5 mb-5">

                        <h2 className="text-lg font-semibold text-gray-900 mb-4">
                            Shipping Details
                        </h2>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">

                            <div>
                                <p className="text-xs text-gray-500">
                                    Shipping Address
                                </p>
                                <p className="font-medium text-gray-900 mt-1">
                                    {purchase.shippingTo || '-'}
                                </p>
                            </div>

                            <div>
                                <p className="text-xs text-gray-500">
                                    Receiver Name
                                </p>
                                <p className="font-medium text-gray-900 mt-1">
                                    {purchase.receiverName || '-'}
                                </p>
                            </div>

                            <div>
                                <p className="text-xs text-gray-500">
                                    Receiver Phone
                                </p>
                                <p className="font-medium text-gray-900 mt-1">
                                    {purchase.receiverPhone || '-'}
                                </p>
                            </div>

                        </div>

                    </div>

                    {/* SPARES TABLE */}
                    <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">

                        <div className="p-5 border-b border-gray-200 flex justify-between items-center">
                            <div>
                                <h2 className="text-lg font-semibold text-gray-900">
                                    Spares
                                </h2>

                                <p className="text-sm text-gray-500 mt-1">
                                    {purchase.spares?.length || 0} item(s)
                                </p>
                            </div>

                            {purchase.currencyId && (
                                <span className="text-sm text-gray-500">
                                    Amounts in {purchase.currencyId.code} (
                                    {purchase.currencyId.symbol})
                                </span>
                            )}
                        </div>

                        <div className="overflow-x-auto">

                            <table className="w-full text-sm">

                                <thead className="bg-gray-950 text-white">

                                    <tr>
                                        <th className="px-4 py-3 text-left">
                                            S.No
                                        </th>

                                        <th className="px-4 py-3 text-left">
                                            Spare Code
                                        </th>

                                        <th className="px-4 py-3 text-left">
                                            Spare Name
                                        </th>

                                        <th className="px-4 py-3 text-left">
                                            Description
                                        </th>

                                        <th className="px-4 py-3 text-left">
                                            Unit
                                        </th>

                                        <th className="px-4 py-3 text-right">
                                            Qty
                                        </th>

                                        <th className="px-4 py-3 text-right">
                                            Price
                                        </th>

                                        {/* <th className="px-4 py-3 text-left">
                                        Tax
                                    </th> */}

                                        <th className="px-4 py-3 text-right">
                                            Tax Amount
                                        </th>

                                        <th className="px-4 py-3 text-right">
                                            Amount
                                        </th>
                                    </tr>

                                </thead>

                                <tbody className="divide-y divide-gray-200">

                                    {purchase.spares?.length > 0 ? (
                                        purchase.spares.map(
                                            (item, index) => (
                                                <tr
                                                    key={
                                                        item._id ||
                                                        item.spareId?._id ||
                                                        index
                                                    }
                                                    className="hover:bg-gray-50"
                                                >
                                                    <td className="px-4 py-3">
                                                        {index + 1}
                                                    </td>

                                                    <td className="px-4 py-3 font-medium text-gray-900">
                                                        {item.spareCode ||
                                                            item.spareId?.spareCode ||
                                                            '-'}
                                                    </td>

                                                    <td className="px-4 py-3">
                                                        {item.spareName ||
                                                            item.spareId?.spareName ||
                                                            '-'}
                                                    </td>

                                                    <td className="px-4 py-3 text-gray-600 max-w-xs">
                                                        {item.description ||
                                                            item.spareId?.description ||
                                                            '-'}
                                                    </td>

                                                    <td className="px-4 py-3">
                                                        {getUnitName(item.unit)}
                                                    </td>

                                                    <td className="px-4 py-3 text-right">
                                                        {item.qty ?? 0}
                                                    </td>

                                                    <td className="px-4 py-3 text-right">
                                                        {currencySymbol}
                                                        {format(
                                                            Number(item.price) || 0
                                                        )}
                                                    </td>

                                                    {/* <td className="px-4 py-3">
                                                    {getTaxName(item.tax)}
                                                </td> */}

                                                    <td className="px-4 py-3 text-right">
                                                        {currencySymbol}
                                                        {format(
                                                            Number(item.taxValue) || 0
                                                        )}
                                                    </td>

                                                    <td className="px-4 py-3 text-right font-semibold">
                                                        {currencySymbol}
                                                        {format(
                                                            Number(item.amount) || 0
                                                        )}
                                                    </td>
                                                </tr>
                                            )
                                        )
                                    ) : (
                                        <tr>
                                            <td
                                                colSpan={10}
                                                className="px-4 py-8 text-center text-gray-500"
                                            >
                                                No spare items found.
                                            </td>
                                        </tr>
                                    )}

                                </tbody>

                            </table>

                        </div>
                    </div>

                    {/* TOTALS */}
                    <div className="flex justify-end mt-5">

                        <div className="w-full md:w-96 bg-white border border-gray-200 rounded-lg p-5 space-y-3">

                            <div className="flex justify-between text-sm">
                                <span className="text-gray-600">
                                    Amount
                                </span>

                                <span className="font-medium">
                                    {currencySymbol}
                                    {format(
                                        purchase.spares?.reduce(
                                            (total, item) =>
                                                total +
                                                (Number(item.amount) || 0),
                                            0
                                        ) || 0
                                    )}
                                </span>
                            </div>

                            <div className="flex justify-between text-sm">
                                <span className="text-gray-600">
                                    Amortization
                                </span>

                                <span className="font-medium">
                                    {currencySymbol}
                                    {format(
                                        Number(purchase.amortization) || 0
                                    )}
                                </span>
                            </div>

                            <div className="flex justify-between text-sm">
                                <span className="text-gray-600">
                                    Freight
                                </span>

                                <span className="font-medium">
                                    {currencySymbol}
                                    {format(
                                        Number(purchase.freight) || 0
                                    )}
                                </span>
                            </div>

                            <div className="border-t border-gray-200 pt-3 flex justify-between">

                                <span className="font-bold text-gray-900">
                                    Total
                                </span>

                                <span className="font-bold text-gray-900">
                                    {currencySymbol}
                                    {format(
                                        Number(purchase.totalAmount) || 0
                                    )}
                                </span>

                            </div>

                        </div>

                    </div>
                </div>
            </div>
            <div className='flex flex-row justify-end mt-4'>
                <span onClick={handlePrint} className='cursor-pointer  p-3 bg-yellow-400 rounded-xl'>Print</span>
                <span onClick={()=>navigate('/admin/spare-purchase-list')} className='cursor-pointer  p-3 border-gray-400 rounded-xl'>Back</span>
            </div>

        </div>
    );
};

export default ViewSparePurchase;