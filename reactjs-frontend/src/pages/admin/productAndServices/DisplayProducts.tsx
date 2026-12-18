import Constants from '@constants/api';
import type { RootState } from '@store/index';
import axios from 'axios';
import { useEffect, useState, useRef, type FC } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate, useSearchParams } from 'react-router-dom';

interface Product {
    name: string;
    code: string;
    description: string;
    quantity: number;
    minimumQty: number;
    maximumQty: number;
    suppliers: string[];
}

interface ApiResponse {
    success: boolean;
    data: Product[];
    totalProducts: number;
    totalPages: number;
    currentPage: number;
}

const SLIDE_INTERVAL = 5000; // auto-advance every 1 second
const LIMIT = 10;

const DisplayProducts: FC = () => {
    const { token } = useSelector((state: RootState) => state.auth);
    const [searchParams, setSearchParams] = useSearchParams();
    const [allProducts, setAllProducts] = useState<Product[]>([]);
    const [totalPages, setTotalPages] = useState(0);
    const [totalProducts, setTotalProducts] = useState(0);
    const [loading, setLoading] = useState(false);
    const [sliding, setSliding] = useState(false);
    const [direction, setDirection] = useState<'left' | 'right'>('left');
    const autoPlayRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const isPaused = useRef(false);

    const page = Number(searchParams.get('page') || 1);
    const startIndex = (page - 1) * LIMIT;

    const fetchProducts = async (targetPage: number) => {
        try {
            setLoading(true);
            const response = await axios.get<ApiResponse>(Constants.DISPLAY_ALL_PRODUCTS_URL, {
                params: { limit: LIMIT, page: targetPage },
                headers: { 'Authorization': `Bearer ${token}` }
            });
            setAllProducts(response.data.data);
            setTotalPages(response.data.totalPages);
            setTotalProducts(response.data.totalProducts);
        } catch (error) {
            console.error('Error fetching products:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchProducts(page);
    }, [page]);

    // Auto-slide
    useEffect(() => {
        if (totalPages <= 1) return;

        const startAutoPlay = () => {
            autoPlayRef.current = setInterval(() => {
                if (!isPaused.current) {
                    goToNextSlide();
                }
            }, SLIDE_INTERVAL);
        };

        startAutoPlay();
        return () => {
            if (autoPlayRef.current) clearInterval(autoPlayRef.current);
        };
    }, [totalPages, page]);

    const animateAndGo = (newPage: number, dir: 'left' | 'right') => {
        if (sliding || loading) return;
        setDirection(dir);
        setSliding(true);
        setTimeout(() => {
            setSearchParams({ page: String(newPage), limit: String(LIMIT) });
            setSliding(false);
        }, 350);
    };

    const goToNextSlide = () => {
        const nextPage = page >= totalPages ? 1 : page + 1;
        animateAndGo(nextPage, 'left');
    };

    // const goToPrevSlide = () => {
    //     const prevPage = page <= 1 ? totalPages : page - 1;
    //     animateAndGo(prevPage, 'right');
    // };

    const goToSlide = (p: number) => {
        if (p === page) return;
        animateAndGo(p, p > page ? 'left' : 'right');
    };

    const getStockStatus = (quantity: number, min: number, max: number) => {
        if (quantity <= min) {
            return { label: 'Low Stock', color: 'text-red-500', dot: 'bg-red-500' };
        }
        if (quantity > max) {
            return { label: 'High Stock', color: 'text-blue-600', dot: 'bg-blue-500' };
        }
        return { label: 'Available Stock', color: 'text-green-600', dot: 'bg-green-500' };
    };

    const navigate = useNavigate();

    const tableHeaders = [
        'S.No',
        'Part Number',
        'Part Description',
        // 'Supplier(s)', 
        'Quantity',
        'Min Qty',
        'Max Qty',
        'Status'
    ]

    return (
        <div className="p-6 bg-gray-50 min-h-screen">
            <style>{`
                @keyframes slideInLeft {
                    from { opacity: 0; transform: translateX(60px); }
                    to   { opacity: 1; transform: translateX(0); }
                }
                @keyframes slideInRight {
                    from { opacity: 0; transform: translateX(-60px); }
                    to   { opacity: 1; transform: translateX(0); }
                }
                @keyframes slideOutLeft {
                    from { opacity: 1; transform: translateX(0); }
                    to   { opacity: 0; transform: translateX(-60px); }
                }
                @keyframes slideOutRight {
                    from { opacity: 1; transform: translateX(0); }
                    to   { opacity: 0; transform: translateX(60px); }
                }
                .slide-enter-left  { animation: slideInLeft  0.35s ease forwards; }
                .slide-enter-right { animation: slideInRight 0.35s ease forwards; }
                .slide-exit-left   { animation: slideOutLeft  0.35s ease forwards; }
                .slide-exit-right  { animation: slideOutRight 0.35s ease forwards; }

                @keyframes progressBar {
                    from { width: 0%; }
                    to   { width: 100%; }
                }
                .progress-bar {
                    animation: progressBar ${SLIDE_INTERVAL}ms linear forwards;
                }
            `}</style>

            {/* Header */}
            <div className="flex items-center justify-between mb-6">
                <div>
                    <h1 className="text-xl font-bold text-gray-900"> Products</h1>
                    <p className="text-sm text-gray-500 mt-0.5">{totalProducts} products · Page {page} of {totalPages}</p>
                </div>

                {/* Pause / Resume */}
                {/* <button
                    onMouseEnter={() => { isPaused.current = true; }}
                    onMouseLeave={() => { isPaused.current = false; }}
                    className="flex items-center gap-2 text-xs font-medium text-gray-500 border border-gray-200 bg-white rounded-lg px-3 py-1.5 hover:bg-gray-50 transition-colors"
                >
                    <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                    Hover to pause
                </button> */}
                <span
                    className="bg-[#0b13a2] hover:bg-[#080e72] text-white px-3 py-1.5  rounded shadow-sm transition-colors duration-200 flex items-center gap-2"
                    onClick={() => navigate('/admin/products')}
                >Back</span>

            </div>

            {/* Slide Card */}
            <div
                className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden relative"
                onMouseEnter={() => { isPaused.current = true; }}
                onMouseLeave={() => { isPaused.current = false; }}
            >
                {/* Progress Bar */}
                {/* {!loading && totalPages > 1 && (
                    <div className="h-0.5 bg-gray-100 w-full">
                        <div
                            key={`${page}-progress`}
                            className="h-full bg-blue-500 progress-bar"
                        />
                    </div>
                )} */}

                {/* Prev / Next Arrows */}
                {/* {totalPages > 1 && (
                    <>
                        <button
                            onClick={goToPrevSlide}
                            className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-white shadow-md border border-gray-100 flex items-center justify-center text-gray-500 hover:bg-blue-50 hover:text-blue-600 transition-colors"
                        >
                            ‹
                        </button>
                        <button
                            onClick={goToNextSlide}
                            className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-white shadow-md border border-gray-100 flex items-center justify-center text-gray-500 hover:bg-blue-50 hover:text-blue-600 transition-colors"
                        >
                            ›
                        </button>
                    </>
                )} */}


                {/* Table */}
                <div
                    key={page}
                    className={`overflow-x-auto ${sliding
                        ? direction === 'left' ? 'slide-exit-left' : 'slide-exit-right'
                        : direction === 'left' ? 'slide-enter-left' : 'slide-enter-right'
                        }`}
                >
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="bg-gray-500 border-b border-gray-100">
                                {tableHeaders.map(col => (
                                    <th key={col} className="px-4 py-3 text-left text-xs font-semibold text-white uppercase tracking-wide whitespace-nowrap">
                                        {col}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                            {loading ? (
                                <tr>
                                    <td colSpan={8} className="py-16 text-center">
                                        <div className="flex flex-col items-center gap-3 text-gray-400">
                                            <div className="w-8 h-8 border-2 border-gray-200 border-t-blue-500 rounded-full animate-spin" />
                                            <span className="text-sm">Loading...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : allProducts.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="py-16 text-center text-gray-400 text-sm">No products found</td>
                                </tr>
                            ) : (
                                allProducts.map((product, index) => {

                                    const status = getStockStatus(
                                        product.quantity,
                                        product.minimumQty,
                                        product.maximumQty
                                    );

                                    return (
                                        <tr key={product.code} className="hover:bg-blue-50/40 transition-colors duration-100">
                                            <td className="px-4 py-3 text-gray-400 font-mono text-xs">{startIndex + index + 1}</td>

                                            <td className="px-4 py-3 max-w-50">
                                                <span className="font-medium text-gray-800 block truncate" title={product.code}>
                                                    {product.code}
                                                </span>
                                            </td>

                                            <td className="px-4 py-3 max-w-50">
                                                <span className="font-medium text-gray-800 block truncate" title={product.description}>
                                                    {product.description}
                                                </span>
                                            </td>

                                            {/* <td className="px-4 py-3">
                                                {product.suppliers.length > 0 ? (
                                                    <div className="flex flex-wrap gap-1">
                                                        {product.suppliers.map((sup, i) => (
                                                            <span key={i} className="">
                                                                {sup},
                                                            </span>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <span className="text-gray-300 text-xs">—</span>
                                                )}
                                            </td> */}

                                            <td className="px-4 py-3">
                                                <span className={`font-semibold text-sm ${status.color}`}>
                                                    {product.quantity}
                                                </span>
                                            </td>

                                            <td className="px-4 py-3 text-gray-500 font-medium">{product.minimumQty}</td>
                                            <td className="px-4 py-3 text-gray-500 font-medium">{product.maximumQty}</td>

                                            <td className="px-4 py-3">
                                                <div className="flex items-center gap-2">
                                                    <span className={`w-2 h-2 rounded-full shrink-0 ${status.dot}`} />
                                                    <span className={`text-xs font-medium ${status.color}`}>
                                                        {status.label}
                                                    </span>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Dot indicators + count */}
                {!loading && totalPages > 1 && (
                    <div className="flex items-center justify-between px-5 py-3 border-t border-gray-100 bg-gray-50/50">
                        <span className="text-sm text-gray-500">
                            Showing <span className="font-semibold text-gray-700">{startIndex + 1}</span>–
                            <span className="font-semibold text-gray-700">{Math.min(startIndex + LIMIT, totalProducts)}</span>
                            {' '}of <span className="font-semibold text-gray-700">{totalProducts}</span>
                        </span>

                        {/* Dot Pagination */}
                        <div className="flex items-center gap-1.5">
                            {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                                <button
                                    key={p}
                                    onClick={() => goToSlide(p)}
                                    className={`rounded-full transition-all duration-300 ${page === p
                                        ? 'w-6 h-2 bg-blue-600'
                                        : 'w-2 h-2 bg-gray-300 hover:bg-gray-400'
                                        }`}
                                />
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default DisplayProducts;