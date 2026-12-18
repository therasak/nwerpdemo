import type {RootState} from '@store/index';
import React, {useRef} from 'react'
import {useSelector} from 'react-redux';
import {useReactToPrint} from 'react-to-print';


const MRINView: React.FC = () => {

    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);


    const componentRef = useRef<HTMLDivElement>(null);
    const handlePrint = useReactToPrint({
        contentRef: componentRef,
        documentTitle: "Invoice",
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
    return (
        <div >

            <div ref={componentRef}>
                {/* Header section  */}
                <div className="w-full h-max border grid grid-cols-[15%_55%_15%_15%]">
                    <div className='flex justify-center items-center'>
                        <img src={systemSettings?.company.companyLogo} alt="company logo" className='w-50 h-25' />
                    </div>
                    <div className='border-l text-center border-r grid grid-cols-1 grid-rows-2'>
                        <div className=' flex justify-center items-center font-bold text-center'>
                            <span>MATERIAL REQUEST / ISSUE NOTE</span>
                        </div>
                        {/* <div>2.2</div> */}
                    </div>
                    <div className='border-r grid grid-rows-7'>
                        <div className='border-b text-[10px] pl-1'>CUSTOMER NAME</div>
                        <div className='border-b text-[10px] pl-1'>PART NO</div>
                        <div className='border-b text-[10px] pl-1'>PART DESCRIPTION</div>
                        <div className='border-b text-[10px] pl-1'>SHOP ORDER NO & DATE</div>
                        <div className='border-b text-[10px] pl-1'>SHOP ORDER QTY</div>
                        <div className='border-b text-[10px] pl-1'>CUSTOMER PO NO</div>
                        <div className='text-[10px] pl-1'>CUSTOMER PO QTY</div>
                    </div>
                    <div className=' grid grid-rows-7'>
                        <div className='border-b text-[10px] pl-1'>C7-LA</div>
                        <div className='border-b text-[10px] pl-1'>Text Here</div>
                        <div className='border-b text-[10px] pl-1'>Text Here</div>
                        <div className='border-b text-[10px] pl-1'>Text Here</div>
                        <div className='border-b text-[10px] pl-1'>Text Here</div>
                        <div className='border-b text-[10px] pl-1'>Text Here</div>
                        <div className='text-[10px] pl-1'>Text</div>
                    </div>
                </div>
                {/* Table Header  Section   */}
                <div className='w-full h-max border-t-0 border-b border-r border-l grid grid-cols-13'>
                    <div className='border-r text-center text-xs'>SUPPLIER NAME</div>
                    <div className='border-r text-center text-xs'>PART NUMBER</div>
                    <div className='border-r text-xs text-center'>PART DESCRIPTION</div>
                    <div className='border-r text-xs text-center'>COLOR</div>
                    <div className='border-r text-xs text-center'>UOM</div>
                    <div className='border-r text-xs text-center'>BOM</div>
                    <div className='border-r text-xs text-center'>REQUIRED QTY</div>
                    <div className='border-r text-xs text-center'>WIP STOCK</div>
                    <div className='border-r text-xs text-center'>ISSUED QTY</div>
                    <div className='border-r text-xs text-center'>EXCESS QTY</div>
                    <div className='border-r text-xs text-center'>GRN No/PGRN No</div>
                    <div className='border-r text-xs text-center'>ISSUED DATE</div>
                    <div className=' text-xs text-center'>LOT TRACEEABILITY</div>
                </div>
                {/* Table Data row Section */}
                <div className='w-full h-max border-t-0 border-b border-r border-l grid grid-cols-13'>
                    <div className='border-r text-center text-xs'>Apti</div>
                    <div className='border-r text-center text-xs'>NWHT-CT003-0010</div>
                    <div className='border-r text-center text-xs'>33522699</div>
                    <div className='border-r text-center text-xs'>Gold/Tin</div>
                    <div className='border-r text-center text-xs'>Nos</div>
                    <div className='border-r text-center text-xs'>2</div>
                    <div className='border-r text-center text-xs'>1000</div>
                    <div className='border-r text-center text-xs'>
                        <input type="number" name="" id="" className='w-full h-max' />
                    </div>
                    <div className='border-r text-center text-xs'>
                        <input type="number" name="" id="" className='w-full' />
                    </div>
                    <div className='border-r text-center text-xs'>
                        <input type="number" name="" id="" className='w-full' />
                    </div>
                    <div className='border-r text-center text-xs'>
                        <input type="number" name="" id="" className='w-full' />
                    </div>
                    <div className='border-r text-center text-xs'>
                        <input type="date" name="" id="" className='w-full' />
                    </div>
                    <div className='text-center text-xs'>
                        <input type="text" name="" id="" className='w-full' />
                    </div>
                </div>
            </div>

            <span
                onClick={handlePrint}
                className="flex justify-end gap-10"
            >
                <span className="px-5 py-2 cursor-pointer bg-purple-600 text-white rounded hover:bg-purple-700 mt-10">Print / Save</span>
            </span>

        </div>
    )
}

export default MRINView