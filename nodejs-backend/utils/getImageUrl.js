const getImageUrl = (path) => {
    
    if (!path) return null;

    const normalizedPath = path.replace(/\\/g, "/");

    const uploadIndex = normalizedPath.indexOf("uploads");
    if (uploadIndex === -1) return null;

    const relativePath = normalizedPath.substring(uploadIndex);

    return `${process.env.BASE_URL}/${relativePath}`;
};

module.exports = getImageUrl;