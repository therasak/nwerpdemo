import {useEffect, useState} from 'react';
import type {FC} from 'react';
import {useNavigate, useParams} from 'react-router-dom';
import axios from 'axios';
import {useSelector} from 'react-redux';
import type {RootState} from '@store/index';
import Constants from '@constants/api';
import {ArrowLeft} from 'lucide-react';
import {toast} from 'react-toastify';

interface SpareLine {
    spare: {
        _id: string;
        spareName: string;
        spareCode: string;
        price: number;
        description?: string;
        unit?: {
            unit_name: string;
            short_name?: string;
        } | null;
    } | null;
    quantity: number;
}

interface RequestedBy {
    _id: string;
    firstName: string;
    lastName: string;
}

interface SpareRequestDetail {
    _id: string;
    req_number: string;
    request_date: string;
    department: string;
    reason: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    spares: SpareLine[];
    requestedById?: RequestedBy | null;
    createdAt: string;
}

const statusStyles: Record<string, string> = {
    PENDING: 'bg-yellow-100 text-yellow-800',
    APPROVED: 'bg-green-100 text-green-800',
    REJECTED: 'bg-red-100 text-red-800',
};

const SpareRequestView: FC = () => {
    const {id} = useParams<{id: string}>();
    const navigate = useNavigate();
    const {token} = useSelector((state: RootState) => state.auth);

    const [request, setRequest] = useState<SpareRequestDetail | null>(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        const fetchRequest = async () => {
            if (!id) return;

            try {
                setLoading(true);

                const response = await axios.get(
                    `${Constants.SPARE_REQUEST_CONTROLLER}/${id}`,
                    {headers: {Authorization: `Bearer ${token}`}}
                );

                setRequest(response.data.data);
            } catch (error) {
                console.error('Failed to fetch spare request:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchRequest();
    }, [id, token]);

    const handleAccept = async () => {
        try {
            setLoading(true);

            const response = await axios.put(
                `${Constants.SPARE_REQUEST_ACCEPT}/${id}`,
                {},
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );
            toast.success(
                response.data?.message || "Spare request accepted successfully."
            );
            navigate('/admin/spare-accept-list')
        } catch (err: any) {
            console.error("Error accepting spare request:", err);
            const errorMessage =
                err.response?.data?.message ||
                "Failed to accept the spare request. Please try again.";

            toast.error(errorMessage);
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return <div className="p-6 text-center text-gray-500">Loading spare request...</div>;
    }

    if (!request) {
        return <div className="p-6 text-center text-gray-500">Spare request not found.</div>;
    }

    return (
        <div className="space-y-4 bg-white">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <button
                        onClick={() => navigate('/admin/spare-accept-list')}
                        className="p-2 rounded-md border border-gray-200 hover:bg-gray-50"
                        title="Back to list"
                    >
                        <ArrowLeft size={16} />
                    </button>
                    <h1 className="text-2xl font-bold text-gray-950">
                        Spare Request {request.req_number}
                    </h1>
                </div>

                <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold ${statusStyles[request.status] ?? 'bg-gray-100 text-gray-800'
                        }`}
                >
                    {request.status}
                </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-gray-50 border border-gray-200 rounded-lg p-4">
                <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase">Request Date</p>
                    <p className="text-sm text-gray-900 mt-1">
                        {new Date(request.request_date).toLocaleDateString()}
                    </p>
                </div>
                <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase">Department</p>
                    <p className="text-sm text-gray-900 mt-1">{request.department}</p>
                </div>
                <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase">Requested By</p>
                    <p className="text-sm text-gray-900 mt-1">
                        {request.requestedById
                            ? `${request.requestedById.firstName} ${request.requestedById.lastName}`
                            : '-'}
                    </p>
                </div>
                <div className="md:col-span-3">
                    <p className="text-xs font-semibold text-gray-500 uppercase">Reason</p>
                    <p className="text-sm text-gray-900 mt-1">{request.reason}</p>
                </div>
            </div>

            <div className="bg-white rounded-lg border border-gray-200">
                <div className="p-4">
                    <table className="w-full border-separate border-spacing-0 overflow-x-auto">
                        <thead className="bg-gray-950 text-white">
                            <tr>
                                <th className="p-3 text-left text-sm font-semibold rounded-tl-md">Product</th>
                                <th className="p-3 text-left text-sm font-semibold">Code</th>
                                <th className="p-3 text-left text-sm font-semibold">Description</th>
                                <th className="p-3 text-left text-sm font-semibold">Unit</th>
                                <th className="p-3 text-left text-sm font-semibold">Quantity</th>
                                <th className="p-3 text-left text-sm font-semibold rounded-tr-md">Price</th>
                            </tr>
                        </thead>

                        <tbody>
                            {request.spares.length === 0 ? (
                                <tr className="bg-white text-gray-950">
                                    <td className="p-3 font-medium text-center" colSpan={6}>
                                        No spares in this request
                                    </td>
                                </tr>
                            ) : (
                                request.spares.map((line, index) => (
                                    <tr key={line.spare?._id || index} className="bg-white text-gray-950 border-b border-gray-200">
                                        <td className="p-3 font-medium">{line.spare?.spareName || '-'}</td>
                                        <td className="p-3">{line.spare?.spareCode || '-'}</td>
                                        <td className="p-3">{line.spare?.description || '-'}</td>
                                        <td className="p-3">{line.spare?.unit?.unit_name || '-'}</td>
                                        <td className="p-3">{line.quantity}</td>
                                        <td className="p-3">{line.spare?.price?.toFixed(2) ?? '-'}</td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
            <div className='flex flex-col items-end'>
                <span
                    className='p-3 bg-yellow-400 rounded-xl cursor-pointer hover:bg-amber-500 text-black font-bold'
                    onClick={handleAccept}
                >Accept</span>
            </div>

        </div>
    );
};

export default SpareRequestView;