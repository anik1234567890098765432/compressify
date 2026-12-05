
const imageInput = document.getElementById("imageInput");
const uploadArea = document.getElementById("uploadArea");
const browseButton = document.getElementById("browseButton");
const compressButton = document.getElementById("compressButton");
const quality = document.getElementById("quality");
const qualityValue = document.getElementById("qualityValue");
const outputFormat = document.getElementById("outputFormat");
const enableResize = document.getElementById("enableResize");
const resizeInputs = document.getElementById("resizeInputs");
const resizeWidth = document.getElementById("resizeWidth");
const resizeHeight = document.getElementById("resizeHeight");
const maintainRatio = document.getElementById("maintainRatio");
const processingMessage = document.getElementById("processingMessage");
const resultsSection = document.getElementById("resultsSection");
const resultsSummary = document.getElementById("resultsSummary");
const resultsGrid = document.getElementById("resultsGrid");
const downloadAllButton = document.getElementById("downloadAllButton");
const clearButton = document.getElementById("clearButton");
const currentYear = document.getElementById("currentYear");

let selectedFiles = [];
let compressedResults = [];

const MAX_FILES = 10;
const MAX_FILE_SIZE = 10 * 1024 * 1024;

currentYear.textContent = new Date().getFullYear();

function showMessage(message) {
    processingMessage.textContent = message;
}

function formatSize(bytes) {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) {
        return (bytes / 1024).toFixed(1) + " KB";
    }
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

function clearOldResults() {
    compressedResults.forEach(result => {
        URL.revokeObjectURL(result.previewUrl);
    });

    compressedResults = [];
    resultsGrid.innerHTML = "";
    resultsSection.hidden = true;
    downloadAllButton.disabled = true;
}

function addFiles(files) {
    clearOldResults();

    const validFiles = [];
    const errors = [];

    for (const file of files) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
            errors.push(file.name + ": unsupported format");
            continue;
        }

        if (file.size > MAX_FILE_SIZE) {
            errors.push(file.name + ": larger than 10 MB");
            continue;
        }

        if (file.size === 0) {
            errors.push(file.name + ": empty file");
            continue;
        }

        validFiles.push(file);
    }

    selectedFiles = validFiles.slice(0, MAX_FILES);

    if (validFiles.length > MAX_FILES) {
        errors.push("Only the first 10 images were selected.");
    }

    compressButton.disabled = selectedFiles.length === 0;
    compressButton.textContent = selectedFiles.length
        ? `Compress ${selectedFiles.length} Image(s)`
        : "Compress Images";

    showMessage(
        `${selectedFiles.length} image(s) selected.` +
        (errors.length ? " " + errors.join(" | ") : "")
    );
}

browseButton.addEventListener("click", () => imageInput.click());

imageInput.addEventListener("change", event => {
    addFiles(Array.from(event.target.files));
    imageInput.value = "";
});

uploadArea.addEventListener("dragover", event => {
    event.preventDefault();
    uploadArea.classList.add("drag-over");
});

uploadArea.addEventListener("dragleave", () => {
    uploadArea.classList.remove("drag-over");
});

uploadArea.addEventListener("drop", event => {
    event.preventDefault();
    uploadArea.classList.remove("drag-over");
    addFiles(Array.from(event.dataTransfer.files));
});

quality.addEventListener("input", () => {
    qualityValue.textContent = quality.value + "%";
});

enableResize.addEventListener("change", () => {
    resizeInputs.classList.toggle("active", enableResize.checked);
});

function loadImage(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();

        img.onload = () => {
            URL.revokeObjectURL(url);
            resolve(img);
        };

        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error("Could not read " + file.name));
        };

        img.src = url;
    });
}

function getDimensions(originalWidth, originalHeight) {
    if (!enableResize.checked) {
        return {
            width: originalWidth,
            height: originalHeight
        };
    }

    const width = Number(resizeWidth.value);
    const height = Number(resizeHeight.value);

    if (!width && !height) {
        throw new Error("Enter a resize width or height.");
    }

    if ((width && width <= 0) || (height && height <= 0)) {
        throw new Error("Resize dimensions must be positive.");
    }

    if (maintainRatio.checked) {
        if (width && height) {
            const scale = Math.min(
                width / originalWidth,
                height / originalHeight
            );

            return {
                width: Math.max(1, Math.round(originalWidth * scale)),
                height: Math.max(1, Math.round(originalHeight * scale))
            };
        }

        if (width) {
            return {
                width,
                height: Math.max(
                    1,
                    Math.round(originalHeight * width / originalWidth)
                )
            };
        }

        return {
            width: Math.max(
                1,
                Math.round(originalWidth * height / originalHeight)
            ),
            height
        };
    }

    return {
        width: width || originalWidth,
        height: height || originalHeight
    };
}

function getExtension(type) {
    if (type === "image/jpeg") return "jpg";
    if (type === "image/webp") return "webp";
    return "png";
}

function canvasToBlob(canvas, type, qualityValue) {
    return new Promise((resolve, reject) => {
        canvas.toBlob(blob => {
            if (blob) resolve(blob);
            else reject(new Error("Image conversion failed."));
        }, type, qualityValue);
    });
}

async function compressImage(file) {
    const img = await loadImage(file);

    const dimensions = getDimensions(img.naturalWidth, img.naturalHeight);

    const canvas = document.createElement("canvas");
    canvas.width = dimensions.width;
    canvas.height = dimensions.height;

    const context = canvas.getContext("2d");

    const requestedFormat = outputFormat.value === "original"
        ? file.type
        : outputFormat.value;

    if (requestedFormat === "image/jpeg") {
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);
    }

    context.drawImage(
        img,
        0,
        0,
        dimensions.width,
        dimensions.height
    );

    const blob = await canvasToBlob(
        canvas,
        requestedFormat,
        Number(quality.value) / 100
    );

    canvas.width = 0;
    canvas.height = 0;

    const extension = getExtension(blob.type);
    const baseName = file.name.replace(/\.[^/.]+$/, "");

    const fileName = baseName + "_compressed." + extension;
    const previewUrl = URL.createObjectURL(blob);

    return {
        name: file.name,
        fileName,
        originalSize: file.size,
        compressedSize: blob.size,
        blob,
        previewUrl,
        width: dimensions.width,
        height: dimensions.height,
        type: blob.type
    };
}

function createResultCard(result) {
    const card = document.createElement("div");
    card.className = "result-card";

    const preview = document.createElement("img");
    preview.className = "result-preview";
    preview.src = result.previewUrl;
    preview.alt = result.name;

    const details = document.createElement("div");
    details.className = "result-details";

    const heading = document.createElement("h3");
    heading.textContent = result.fileName;

    const original = document.createElement("p");
    original.textContent = "Original: " + formatSize(result.originalSize);

    const compressed = document.createElement("p");
    compressed.textContent = "Compressed: " + formatSize(result.compressedSize);

    const difference = document.createElement("p");

    const percentage = (
        (result.originalSize - result.compressedSize) /
        result.originalSize * 100
    );

    if (percentage > 0) {
        difference.textContent = percentage.toFixed(1) + "% smaller";
    } else if (percentage < 0) {
        difference.textContent = Math.abs(percentage).toFixed(1) + "% larger";
    } else {
        difference.textContent = "No size change";
    }

    const downloadButton = document.createElement("button");
    downloadButton.className = "download-button";
    downloadButton.textContent = "Download";

    downloadButton.addEventListener("click", () => {
        const link = document.createElement("a");
        link.href = result.previewUrl;
        link.download = result.fileName;
        link.click();
    });

    details.append(
        heading,
        original,
        compressed,
        difference,
        downloadButton
    );

    card.append(preview, details);
    resultsGrid.appendChild(card);
}

compressButton.addEventListener("click", async () => {
    if (!selectedFiles.length) return;

    if (enableResize.checked) {
        const width = Number(resizeWidth.value);
        const height = Number(resizeHeight.value);

        if (!width && !height) {
            showMessage("Please enter a resize width or height.");
            return;
        }
    }

    clearOldResults();
    compressButton.disabled = true;
    compressButton.textContent = "Compressing...";

    let completed = 0;
    let failed = 0;

    for (const file of selectedFiles) {
        showMessage(`Compressing ${completed + failed + 1} of ${selectedFiles.length}...`);

        try {
            const result = await compressImage(file);
            compressedResults.push(result);
            createResultCard(result);
            completed++;
        } catch (error) {
            console.error(error);
            failed++;
        }
    }

    resultsSection.hidden = compressedResults.length === 0;
    downloadAllButton.disabled = compressedResults.length === 0;

    if (compressedResults.length) {
        const originalTotal = compressedResults.reduce(
            (sum, item) => sum + item.originalSize, 0
        );

        const compressedTotal = compressedResults.reduce(
            (sum, item) => sum + item.compressedSize, 0
        );

        const saved = originalTotal - compressedTotal;
        const percentage = originalTotal
            ? (saved / originalTotal * 100).toFixed(1)
            : 0;

        resultsSummary.textContent =
            `${completed} image(s) processed. ` +
            `Original: ${formatSize(originalTotal)}. ` +
            `New size: ${formatSize(compressedTotal)}. ` +
            (saved >= 0
                ? `Saved ${formatSize(saved)} (${percentage}%).`
                : `Files increased by ${formatSize(-saved)}.`);
    }

    showMessage(
        `Finished! ${completed} successful, ${failed} failed.`
    );

    compressButton.disabled = selectedFiles.length === 0;
    compressButton.textContent = "Compress Images";
});

downloadAllButton.addEventListener("click", async () => {
    if (!compressedResults.length) return;

    if (typeof JSZip === "undefined") {
        showMessage("ZIP library did not load. Check your internet connection.");
        return;
    }

    downloadAllButton.disabled = true;
    downloadAllButton.textContent = "Creating ZIP...";

    try {
        const zip = new JSZip();

        compressedResults.forEach(result => {
            zip.file(result.fileName, result.blob);
        });

        const zipBlob = await zip.generateAsync({
            type: "blob"
        });

        const zipUrl = URL.createObjectURL(zipBlob);
        const link = document.createElement("a");

        link.href = zipUrl;
        link.download = "Compressify_Images.zip";
        link.click();

        setTimeout(() => URL.revokeObjectURL(zipUrl), 1000);

        showMessage("Your ZIP file is ready!");
    } catch (error) {
        console.error(error);
        showMessage("Could not create ZIP file. Please try again.");
    } finally {
        downloadAllButton.disabled = false;
        downloadAllButton.textContent = "Download All (ZIP)";
    }
});

clearButton.addEventListener("click", () => {
    selectedFiles = [];
    clearOldResults();

    compressButton.disabled = true;
    compressButton.textContent = "Compress Images";

    showMessage("All images cleared.");
});

const menuToggle = document.getElementById("menuToggle");
const navLinks = document.querySelector(".nav-links");

if (menuToggle && navLinks) {
    menuToggle.addEventListener("click", () => {
        navLinks.classList.toggle("active");
    });

    navLinks.querySelectorAll("a").forEach(link => {
        link.addEventListener("click", () => {
            navLinks.classList.remove("active");
        });
    });
}
