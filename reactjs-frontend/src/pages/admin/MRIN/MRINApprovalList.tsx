import type {FC} from "react";
import {useEffect, useState} from "react";
import {useNavigate, useSearchParams} from "react-router-dom";
import Table from "@components/admin/Table";
import TableRow from "@components/admin/TableRow";
import Constants from "@constants/api";
import axios from "axios";
import {useSelector} from "react-redux";
import type {RootState} from "@store/index";
import PaginationWrapper from "@components/admin/PaginationWrapper";
// import ProfileCard from "@components/admin/ProfileImage";

interface MRINItem {
    id: string;
    productId: string;
    name: string;
    description?: string;
    code?: string;
    customer?: string;
}

interface MRIN {
    id: string;
    mrinNumber: string;
    saleOrderNumber: string;
    finalGood?:{
        id?:string;
        name?:string;
        code?:string
    }
    billTo?: {
        name?: string;
        code?: string;
        email?: string;
        image?: string;
    };
    items?: MRINItem[];
    createdAt: string;
    isApproved?: boolean;
    status?: string;
}

interface Pagination {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

const MRINApprovalList: FC = () => {

    const navigate = useNavigate();
    const [_isLoading, setIsLoading] = useState<boolean>(false);

    const [pagination, setPagination] = useState<Pagination>({
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 1
    });

    const [searchParams, setSearchParams] = useSearchParams();

    const search = searchParams.get('search') || '';
    const limit = Number(searchParams.get('limit') || 10);
    const page = Number(searchParams.get('page') || 1);

    const from = (page - 1) * limit + 1;
    const to = Math.min(page * limit, pagination.total);
    const {token} = useSelector((state: RootState) => state.auth);

    const [saleOrders, setSaleOrders] = useState<MRIN[]>([])

    const fetchSaleOrders = async () => {
        try {
            setIsLoading(true);

            const response = await axios.get(
                Constants.FETCH_APPROVAL_MRIN,
                {
                    params: {search, limit, page},
                    headers: {Authorization: `Bearer ${token}`}
                }
            );

            const data = response?.data?.data;
            setSaleOrders(response?.data?.data?.mrins)
            setPagination(data?.pagination || {
                total: 0,
                page: 1,
                limit: 10,
                totalPages: 1
            });

        } catch (error) {
            console.error("Error fetching sale orders:", error);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchSaleOrders();
    }, [search, limit, page]);

    // const confirmApprove = async (id: string) => {
    //     try {
    //         setIsApproving(true);

    //         await axios.put(
    //             `${Constants.APPROVE_MRIN}/${id}`,
    //             {},
    //             { headers: { Authorization: `Bearer ${token}` } }
    //         );

    //         setIsApproveModalOpen(null);
    //         fetchSaleOrders();

    //     } catch (error) {
    //         console.error("Approval failed", error);
    //     } finally {
    //         setIsApproving(false);
    //     }
    // };

    const tableHeader = ["#", "MRIN Number", "Sale order Number", "FG Part Number", "Date", "Status", "Action"];

    const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setSearchParams({
            search: e.target.value,
            limit: String(limit),
            page: '1'
        });
    };

    const handleLimitChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        setSearchParams({
            search,
            limit: e.target.value,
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

    return (
        <div className="space-y-4">
            {/* HEADER */}
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold">
                    Material Request / Issue Note Approval Pending
                </h1>
            </div>

            {/* SEARCH + LIMIT */}
            <div className="flex justify-between gap-4">
                <input
                    type="text"
                    placeholder="Search MRIN..."
                    value={search}
                    onChange={handleSearchChange}
                    className="border border-gray-300 rounded-md px-4 py-2 w-full md:w-64 text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                />

                <select
                    value={limit}
                    onChange={handleLimitChange}
                    className="border border-gray-300 px-3 py-2 rounded-md bg-white text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                >
                    {[10, 25, 50].map((n) => (
                        <option key={n} value={n}>
                            {n} / page
                        </option>
                    ))}
                </select>
            </div>

            {/* TABLE */}
            <Table headers={tableHeader}>
                {saleOrders?.map((item, index) => (
                    <TableRow
                        key={item.id}
                        row={item}
                        index={(page - 1) * limit + index + 1}
                        columns={[
                            item.mrinNumber,
                            item.saleOrderNumber,
                            // <ProfileCard
                            //     // imageUrl={item.billTo?.image || undefined}
                            //     name={item.billTo?.code || ''}
                            //     // email={item.billTo?.email || ''}
                            // />,
                            item?.finalGood?.code,
                            item.createdAt,
                            <span
                                className={`px-2 py-1 rounded-full text-xs font-semibold ${
                                    item.isApproved
                                        ? 'bg-green-100 text-green-800'
                                        : 'bg-yellow-100 text-yellow-800'
                                }`}
                            >
                                {item.status || (item.isApproved ? 'Completed' : 'Pending')}
                            </span>,
                            <button
                                onClick={() => navigate(`/admin/mrin-approval/view/${item.id}`)}
                                className="text-green-600 text-sm hover:text-green-700 hover:underline"
                            >
                                View
                            </button>
                        ]}
                    />
                ))}

                {saleOrders.length === 0 && (
                    <tr>
                        <td colSpan={tableHeader.length} className="text-center py-4">
                            No MRIN found
                        </td>
                    </tr>
                )}
            </Table>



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
};

export default MRINApprovalList;
