const Counter = require("@models/Counter");

// Get financial year (April to March)
const getFinancialYear = () => {
    const now = new Date();

    let startYear = now.getFullYear();
    let endYear = now.getFullYear() + 1;

    if (now.getMonth() < 3) { // Jan, Feb, Mar
        startYear -= 1;
        endYear -= 1;
    }

    // const fyStart = String(startYear).slice(-2) + "04";
    // const fyEnd = String(endYear).slice(-2) + "03";

    const fyStart = String(startYear).slice(-2);
    const fyEnd = String(endYear).slice(-2);

    // return `${fyStart}/${fyEnd}`;
    return `${fyStart}-${fyEnd}`;
};

// Get next sequence
const getNextSequence = async (name, session) => {
    const counter = await Counter.findOneAndUpdate(
        { name },
        { $inc: { seq: 1 } },
        { new: true, upsert: true, session }
    );

    console.log("cjecl no",counter)

    return counter.seq;
};

// Id generate
const generateDocId = async (modulePrefix, session) => {
    const fy = getFinancialYear();

    const counterName = `${modulePrefix}_${fy}`;

    const seq = await getNextSequence(counterName, session);

    // Pad sequence → 001, 002, 003...
    const paddedSeq = String(seq).padStart(3, '0');

    if (modulePrefix === "INV") {
        return `NWHT/${fy}/${paddedSeq}`;
    }

    return `NWHT/${modulePrefix}/${fy}/${paddedSeq}`;
};

module.exports = generateDocId;