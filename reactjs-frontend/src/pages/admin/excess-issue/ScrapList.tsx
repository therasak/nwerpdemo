import type { FC } from "react";
import { useEffect, useState } from "react";
import type { RootState } from "@store/index";
import axios from "axios";
import Table from "@components/admin/Table";
import TableRow from "@components/admin/TableRow";
import PaginationWrapper from "@components/admin/PaginationWrapper";
import Constants from "@constants/api";
import { useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import { subMonths, format as formatDateFn } from "date-fns";

interface Scrap {
  _id: string;
  productId?: {
    name?: string;
    code?: string;
  };
  quantity: number;
  scrappedAt: string;
}

interface Pagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const ScrapList: FC = () => {

  const { token } = useSelector((state: RootState) => state.auth);

  const [scraps, setScraps] = useState<Scrap[]>([]);
  const [searchParams, setSearchParams] = useSearchParams();

  const page = Number(searchParams.get("page") || 1);
  const limit = Number(searchParams.get("limit") || 10);

  const [startDate, setStartDate] = useState<string>(
        searchParams.get('startDate') || formatDateFn(subMonths(new Date(), 1), 'yyyy-MM-dd')
    );
    const [endDate, setEndDate] = useState<string>(
        searchParams.get('endDate') || formatDateFn(new Date(), 'yyyy-MM-dd')
    );

  const [pagination, setPagination] = useState<Pagination>({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1
  });

  const fetchScraps = async () => {
    try {
      const res = await axios.get(
        Constants.FETCH_SCRAP_LOGS,
        {
          params: { page, limit, startDate, endDate },
          headers: { Authorization: `Bearer ${token}` }
        }
      );

      const data = res.data.data;

      setScraps(data.scraps);
      setPagination(data.pagination);

    } catch (error) {
      console.error("Error fetching scraps", error);
    }
  };

  useEffect(() => {
    fetchScraps();
  }, [page, limit, startDate, endDate]);

  const handlePageChange = (newPage: number) => {
    setSearchParams({
      page: String(newPage),
      limit: String(limit),
      startDate,
      endDate
    });
  };

  const tableHeader = [
    "#",
    "Product",
    "Code",
    "Quantity",
    "Date"
  ];

  const from = (page - 1) * limit + 1;
  const to = Math.min(page * limit, pagination.total);

  return (
    <div className="space-y-4">

      <h1 className="text-2xl font-bold">Scrap Logs</h1>

      {/* DATE FILTER */}
      <div className="flex gap-4 items-center">
        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="border px-3 py-2 rounded"
        />

        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          className="border px-3 py-2 rounded"
        />
      </div>

      {/* TABLE */}
      <Table headers={tableHeader}>
        {scraps.map((item, index) => (
          <TableRow
            key={item._id}
            index={(page - 1) * limit + index + 1}
            row={item}
            columns={[
              item.productId?.name || "-",
              item.productId?.code || "-",
              item.quantity,
              new Date(item.scrappedAt).toLocaleDateString('en-GB')
            ]}
          />
        ))}

        {scraps.length === 0 && (
          <tr>
            <td colSpan={tableHeader.length} className="text-center py-4">
              No scrap data found
            </td>
          </tr>
        )}
      </Table>

      {/* PAGINATION */}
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

export default ScrapList;