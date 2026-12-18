import {useEffect, useState, type FC} from "react";
import {CheckCircle2, CircleDashed} from "lucide-react";
import Table from "@components/admin/Table";
import {useNavigate, useSearchParams} from "react-router-dom";
import axios from "axios";
import {useSelector} from "react-redux";
import type {RootState} from "@store/index";
import Constants from "@constants/api";
import TableRow from "@components/admin/TableRow";
import {toast} from "react-toastify";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import useDateFormatter from "@hooks/useDateFormatter";
import ProfileCard from "@components/admin/ProfileImage";

interface GrnApproval {
    id: string;
    purchaseOrderId: string;
    grnNumber: string;
    grnDate: string;
    grnApproval: boolean;
    billTo?: {
        id: string;
        supplier_name: string;
        supplier_email: string;
        supplier_phone: string;
        profileImage: string;
    };
    createdAt: string;
}

interface PaginationData {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

const GrnApprovalList: FC = () => {
    const {token} = useSelector((state: RootState) => state.auth);
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);

    // State for the list of GRNs and pagination
    const [grns, setGrns] = useState<GrnApproval[]>([]);
    const [pagination, setPagination] = useState<PaginationData>({total: 0, page: 1, limit: 10, totalPages: 1});

    // Using URL search parameters to manage state for search, limit, and page
    const [searchParams, setSearchParams] = useSearchParams();
    const search = searchParams.get('search') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);
    const [isGrnLoading, setIsGrnLoading] = useState<boolean>(false);
    const {formatDate} = useDateFormatter();
    const navigate = useNavigate()

    // Handlers for updating URL search parameters
    const handleSearch = (keyword: string) => {
        setSearchParams({
            search: keyword,
            limit: String(limit),
            page: '1'
        });
    };

    const handlePageLengthChange = (newLimit: number) => {
        setSearchParams({
            search,
            limit: String(newLimit),
            page: '1'
        });
    };

    const handlePageChange = (newPage: number) => {
        setSearchParams({
            search,
            limit: String(limit),
            page: String(newPage)
        });
    };

    // Fetch GRNs whenever search, limit, or page changes
    useEffect(() => {
        fetchGrns(search, limit, page);
    }, [search, limit, page, token]);

    const fetchGrns = async (search?: string, limit?: number, page?: number) => {
        try {
            setIsGrnLoading(true);
            const response = await axios.get(Constants.GET_GRN_APPROVALS_URL, {
                params: {search, limit, page},
                headers: {'Authorization': `Bearer ${token}`}
            });

            setGrns(response.data.data?.grns ?? []);
            setPagination(response.data.data?.pagination ?? {total: 0, page: 1, limit: 10, totalPages: 1});
        } catch (error) {
            console.error('Error fetching GRNs:', error);
            toast.error('Failed to fetch GRNs.');
        } finally {
            setIsGrnLoading(false);
        }
    };

    const tableHeaders = [
        "S No",
        "PO No",
        "GRN Number",
        "Supplier",
        "GRN Date",
        "Action"
    ];

    // Calculate pagination display text
    const from = (pagination.page - 1) * pagination.limit + 1;
    const to = Math.min(pagination.page * pagination.limit, pagination.total);

    const handleApproval = (grn: GrnApproval) => {
        navigate(`/admin/grn/approve/${grn.id}`);
    }

    return (
        <div className="space-y-4">
            <h1 className="text-2xl font-bold text-gray-950 ">GRN Approvals</h1>

            {/* Search Input & PageLength */}
            <div className="flex justify-between items-center">
                <input
                    type="text"
                    placeholder="Search..."
                    value={search}
                    onChange={(e) => handleSearch(e.target.value)}
                    className="border border-gray-300 rounded-md px-4 py-2 w-full md:w-64  text-gray-950  focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                />
                <div className="flex flex-row gap-2">
                    <select
                        value={limit}
                        onChange={(e) => handlePageLengthChange(Number(e.target.value))}
                        className="border border-gray-300 px-3 py-2 rounded-md bg-white  text-gray-950  focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                    >
                        {[10, 25, 50].map((num) => (
                            <option className="text-gray-950 " key={num} value={num}>{num} / page</option>
                        ))}
                    </select>
                </div>
            </div>

            <Table headers={tableHeaders}>
                {!isGrnLoading && grns && grns.map((grn, index) => (
                    <TableRow
                        key={grn.id}
                        index={(page - 1) * limit + index + 1}
                        row={grn}
                        columns={[
                            <span className="text-indigo-600">{grn.purchaseOrderId}</span>,
                            grn.grnNumber,
                            <ProfileCard
                                imageUrl={grn.billTo?.profileImage}
                                name={grn.billTo?.supplier_name || ''}
                            />,
                            formatDate(grn.grnDate, systemSettings?.dateFormat.format || 'd-m-Y'),
                            grn.grnApproval ? (
                                <span
                                    title="Approved"
                                    className="inline-flex items-center gap-1 text-green-600"
                                >
                                    <CheckCircle2 size={18} />
                                </span>
                            ) : (
                                <span
                                    title="Approval Pending"
                                    className="inline-flex items-center gap-1 cursor-pointer text-yellow-600"
                                    onClick={() => {handleApproval(grn)}}
                                >
                                    <CircleDashed size={18} />
                                </span>
                            ),
                        ]}
                    />
                ))}

                {!isGrnLoading && grns.length === 0 && (
                    <tr>
                        <td colSpan={6} className="text-center py-4 text-gray-950  font-semibold">
                            No GRNs found
                        </td>
                    </tr>
                )}

                {isGrnLoading && (
                    <tr key="table-loader">
                        <td className="text-center py-2 text-gray-950  font-semibold" colSpan={6}>
                            <LoaderSpinner />
                        </td>
                    </tr>
                )}
            </Table>

            {/* Pagination Component */}
            <PaginationWrapper
                count={pagination.totalPages}
                page={page}
                from={from}
                to={to}
                total={pagination.total}
                onChange={(_, newPage) => handlePageChange(newPage)}
                paginationVariant="outlined"
                paginationShape="rounded"
            />
        </div>
    );
}

export default GrnApprovalList;
