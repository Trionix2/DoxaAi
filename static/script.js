// ==========================================
// DOXA AI - MAIN SCRIPT ENGINE (SUPABASE SYNC + STT)
// ==========================================

// Global Welcome & Auth Guard (Relaxed to prevent unwanted redirect loops)
if (!localStorage.getItem("doxa_welcomed")) {
    localStorage.setItem("doxa_welcomed", "true");
}

// Configure marked globally using the correct modern syntax
if (typeof marked !== 'undefined') {
    marked.use({
        gfm: true,
        breaks: true
    });
}

document.addEventListener("DOMContentLoaded", () => {
    const inputField = document.getElementById("user-input");
    const welcomeContainer = document.getElementById("welcome-container");
    const chatStream = document.getElementById("chat-stream");
    const sendBtn = document.getElementById("send-btn");
    const recentsContainer = document.getElementById("recents-container");
    const newChatBtn = document.getElementById("new-chat-btn");
    const clearHistoryBtn = document.getElementById("clear-history-btn");
    const sidebarSearch = document.getElementById("sidebar-search");
    
    const menuBtn = document.getElementById("menu-btn");
    const sidebar = document.getElementById("sidebar");
    const sidebarOverlay = document.getElementById("sidebar-overlay");
    const hubSpinner = document.getElementById("hub-spinner");

    // Enforce smooth structural overflow properties and flex alignment on chat stream
    if (chatStream) {
        chatStream.style.overflowY = "auto";
        chatStream.style.overflowX = "hidden";
        chatStream.style.display = "flex";
        chatStream.style.flexDirection = "column";
        chatStream.style.justifyContent = "center"; 
        chatStream.style.alignItems = "center";
        chatStream.style.paddingBottom = "120px"; 
    }

    // Fix welcome container centering matching Gemini's layout
    if (welcomeContainer) {
        welcomeContainer.style.display = "flex";
        welcomeContainer.style.flexDirection = "column";
        welcomeContainer.style.alignItems = "center";
        welcomeContainer.style.justifyContent = "center";
        welcomeContainer.style.width = "100%";
        welcomeContainer.style.maxWidth = "650px";
        welcomeContainer.style.margin = "auto";
        welcomeContainer.style.padding = "0 20px";
    }

    // ==========================================
    // GEMINI-STYLE ATTACHMENT CARD PREVIEW
    // ==========================================
    let attachedFile = null;

    const imageInput = document.createElement("input");
    imageInput.type = "file";
    imageInput.accept = "image/*";
    imageInput.style.display = "none";
    document.body.appendChild(imageInput);

    const docInput = document.createElement("input");
    docInput.type = "file";
    docInput.accept = ".pdf,.txt,.docx,.doc,.csv,.xlsx,.json,.py,.js,.html,.css";
    docInput.style.display = "none";
    document.body.appendChild(docInput);

    const uploadImageOption = document.getElementById("upload-image-option");
    const uploadDocOption = document.getElementById("upload-doc-option");
    const uploadMenu = document.getElementById("upload-menu");
    const plusIcon = document.getElementById("plus-icon");

    if (uploadImageOption) {
        uploadImageOption.addEventListener("click", () => {
            if (uploadMenu) uploadMenu.classList.add("hidden");
            if (plusIcon) plusIcon.classList.remove("spin-toggle", "text-purple-400");
            imageInput.click();
        });
    }

    if (uploadDocOption) {
        uploadDocOption.addEventListener("click", () => {
            if (uploadMenu) uploadMenu.classList.add("hidden");
            if (plusIcon) plusIcon.classList.remove("spin-toggle", "text-purple-400");
            docInput.click();
        });
    }

    const inputWrapperContainer = inputField ? inputField.closest(".bg-\\[\\#1e1f20\\]") : null;
    let previewContainer = null;
    if (inputWrapperContainer) {
        inputWrapperContainer.style.margin = "0 auto 16px auto";
        inputWrapperContainer.style.width = "100%";
        inputWrapperContainer.style.maxWidth = "720px";
        
        previewContainer = document.createElement("div");
        previewContainer.className = "flex flex-wrap gap-2 px-2 pt-1 pb-2 hidden";
        inputWrapperContainer.insertBefore(previewContainer, inputWrapperContainer.firstChild);
    }

    function handleFileSelected(file) {
        if (!file) return;
        attachedFile = file;
        renderGeminiCardPreview(file);
    }

    imageInput.addEventListener("change", (e) => handleFileSelected(e.target.files[0]));
    docInput.addEventListener("change", (e) => handleFileSelected(e.target.files[0]));

    function renderGeminiCardPreview(file) {
        if (!previewContainer) return;
        previewContainer.innerHTML = "";
        previewContainer.classList.remove("hidden");

        const isImage = file.type.startsWith("image/");
        const objectURL = isImage ? URL.createObjectURL(file) : null;

        const card = document.createElement("div");
        card.className = "relative group w-24 h-28 bg-[#131314] border border-slate-700/80 rounded-2xl overflow-hidden flex flex-col shadow-md animate-fade-in";

        if (isImage) {
            card.innerHTML = `
                <div class="h-16 w-full bg-black/40 overflow-hidden relative">
                    <img src="${objectURL}" class="w-full h-full object-cover" />
                </div>
                <div class="flex-1 p-1.5 flex items-center">
                    <span class="text-[10px] text-slate-300 truncate w-full block text-center">${escapeHTML(file.name)}</span>
                </div>
            `;
        } else {
            card.innerHTML = `
                <div class="h-16 w-full bg-[#282a2c] flex items-center justify-center text-purple-400">
                    <i class="fa-solid fa-file-lines text-2xl"></i>
                </div>
                <div class="flex-1 p-1.5 flex items-center">
                    <span class="text-[10px] text-slate-300 truncate w-full block text-center">${escapeHTML(file.name)}</span>
                </div>
            `;
        }

        const removeBtn = document.createElement("button");
        removeBtn.type = "button";
        removeBtn.className = "absolute top-1.5 right-1.5 w-6 h-6 bg-black/70 hover:bg-black text-white rounded-full flex items-center justify-center text-xs transition-colors shadow-sm";
        removeBtn.innerHTML = `<i class="fa-solid fa-xmark"></i>`;
        removeBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            clearAttachedFile();
        });

        card.appendChild(removeBtn);
        previewContainer.appendChild(card);
    }

    function clearAttachedFile() {
        attachedFile = null;
        imageInput.value = "";
        docInput.value = "";
        if (previewContainer) {
            previewContainer.innerHTML = "";
            previewContainer.classList.add("hidden");
        }
    }

    // ==========================================
    // AUTHENTICATION & PROFILE CONFIGURATION
    // ==========================================
    const currentUser = localStorage.getItem("doxa_current_user") || "User";
    const currentUserEmail = localStorage.getItem("doxa_user_email") || "";

    const sidebarUsernameEl = document.getElementById("sidebar-username");
    const sidebarAvatarEl = document.getElementById("sidebar-avatar-initial");

    if (sidebarUsernameEl) {
        sidebarUsernameEl.innerText = currentUser;
    }
    if (sidebarAvatarEl) {
        sidebarAvatarEl.innerText = currentUser.charAt(0).toUpperCase();
    }

    loadChatHistory();

    if (hubSpinner) {
        hubSpinner.classList.add("timed-spin-3d");
    }

    function toggleSidebar() {
        if (!sidebar || !sidebarOverlay) return;
        const isOpen = !sidebar.classList.contains("-translate-x-full");
        if (isOpen) {
            sidebar.classList.add("-translate-x-full");
            sidebarOverlay.classList.add("hidden");
        } else {
            sidebar.classList.remove("-translate-x-full");
            sidebarOverlay.classList.remove("hidden");
        }
    }

    if (menuBtn) menuBtn.addEventListener("click", toggleSidebar);
    if (sidebarOverlay) sidebarOverlay.addEventListener("click", toggleSidebar);

    if (newChatBtn) {
        newChatBtn.addEventListener("click", () => {
            if (chatStream) {
                chatStream.style.opacity = "0";
                setTimeout(() => {
                    chatStream.innerHTML = "";
                    chatStream.classList.add("hidden");
                    chatStream.style.opacity = "1";
                    chatStream.style.justifyContent = "center";
                }, 200);
            }
            if (welcomeContainer) {
                welcomeContainer.classList.remove("hidden");
                welcomeContainer.style.opacity = "1";
            }
            if (inputField) {
                inputField.value = "";
                inputField.style.height = "auto";
            }
            clearAttachedFile();
            localStorage.removeItem("doxa_active_chat_id");
            if (window.innerWidth < 768) toggleSidebar();
        });
    }

    if (clearHistoryBtn) {
        clearHistoryBtn.addEventListener("click", async () => {
            if (confirm("Clear all chat history from database?")) {
                try {
                    await fetch("/api/clear-chats", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ email: currentUserEmail })
                    });
                } catch (err) {
                    console.error("Failed to clear remote chat history:", err);
                }

                localStorage.removeItem("doxa_active_chat_id");
                if (recentsContainer) {
                    recentsContainer.innerHTML = `<p class="text-xs text-slate-500 px-3 py-2 italic animate-fade-in">No recent chats</p>`;
                }
                if (chatStream) {
                    chatStream.innerHTML = "";
                    chatStream.classList.add("hidden");
                }
                if (welcomeContainer) {
                    welcomeContainer.classList.remove("hidden");
                }
            }
        });
    }

    if (sidebarSearch && recentsContainer) {
        sidebarSearch.addEventListener("input", (e) => {
            const term = e.target.value.toLowerCase();
            recentsContainer.querySelectorAll(".recent-item").forEach(item => {
                const text = (item.getAttribute("data-title") || "").toLowerCase();
                item.style.display = text.includes(term) ? "flex" : "none";
            });
        });
    }

    if (inputField) {
        inputField.addEventListener("input", function() {
            this.style.height = "auto";
            this.style.height = Math.min(this.scrollHeight, 128) + "px";
        });
    }

    async function handleSend(customQuery = null, messageIdToReplace = null) {
        let query = customQuery || (inputField ? inputField.value.trim() : "");
        if (!query && !attachedFile) return;

        let displayQuery = query;
        let fileDataPayload = null;

        if (attachedFile) {
            displayQuery = `[Attached File: ${attachedFile.name}] ${query}`;
            
            fileDataPayload = await new Promise((resolve) => {
                const reader = new FileReader();
                reader.onload = () => {
                    const base64String = reader.result.split(',')[1];
                    resolve({
                        mime_type: attachedFile.type,
                        data: base64String,
                        name: attachedFile.name
                    });
                };
                reader.readAsDataURL(attachedFile);
            });
        }

        if (welcomeContainer && !welcomeContainer.classList.contains("hidden")) {
            welcomeContainer.style.opacity = "0";
            setTimeout(() => {
                welcomeContainer.classList.add("hidden");
                welcomeContainer.style.opacity = "1";
                if (chatStream) {
                    chatStream.classList.remove("hidden");
                    chatStream.style.justifyContent = "flex-start";
                }
            }, 200);
        } else if (chatStream) {
            chatStream.classList.remove("hidden");
            chatStream.style.justifyContent = "flex-start";
        }

        if (messageIdToReplace) {
            const targetEl = document.getElementById(messageIdToReplace);
            if (targetEl) targetEl.remove();
        }

        const userMsgId = 'msg_user_' + Date.now();
        appendMessage(displayQuery, "user", userMsgId);
        
        if (!customQuery && inputField) {
            inputField.value = "";
            inputField.style.height = "auto";
        }
        clearAttachedFile();

        const loadingId = appendLoadingIndicator();

        try {
            const response = await fetch("/api/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ 
                    username: currentUser,
                    email: currentUserEmail,
                    query: query,
                    file: fileDataPayload,
                    history: [{ role: "user", parts: [displayQuery] }] 
                })
            });

            if (response.status === 401 || response.status === 302) {
                window.location.href = "login";
                return;
            }

            if (!response.ok) throw new Error("Failed to connect to server.");

            const data = await response.json();
            const aiReply = data.response || data.message || "No response data returned from core.";

            removeLoadingIndicator(loadingId);
            
            const aiMsgId = 'msg_ai_' + Date.now();
            appendMessage(aiReply, "ai", aiMsgId);

            await saveToSupabase(displayQuery, aiReply);

        } catch (error) {
            console.error("API Error:", error);
            removeLoadingIndicator(loadingId);
            const fallbackError = "⚠️ Connection error: Unable to reach Doxa AI backend server.";
            const aiMsgId = 'msg_ai_' + Date.now();
            appendMessage(fallbackError, "ai", aiMsgId);
            await saveToSupabase(displayQuery, fallbackError);
        }
    }

    function enhanceCodeBlocks(containerElement) {
        const codeBlocks = containerElement.querySelectorAll('pre code');
        codeBlocks.forEach((codeEl) => {
            const preEl = codeEl.parentElement;
            if (preEl.parentElement.classList.contains('code-wrapper')) return;

            let lang = 'CODE';
            const classList = codeEl.className.split(' ');
            for (let cls of classList) {
                if (cls.startsWith('language-')) {
                    lang = cls.replace('language-', '').toUpperCase();
                    break;
                }
            }

            const wrapper = document.createElement('div');
            wrapper.className = 'code-wrapper';
            wrapper.style.cssText = 'margin: 16px 0; border-radius: 12px; overflow: hidden; background: #1e1e2f; border: 1px solid #333;';

            const header = document.createElement('div');
            header.className = 'code-header';
            header.style.cssText = 'display: flex; justify-content: space-between; align-items: center; background: #282838; padding: 8px 16px; color: #aaa; font-size: 13px; font-family: monospace;';

            const langSpan = document.createElement('span');
            langSpan.innerText = lang;

            const btnGroup = document.createElement('div');
            btnGroup.style.cssText = 'display: flex; gap: 8px; align-items: center;';

            const downloadBtn = document.createElement('button');
            downloadBtn.type = 'button';
            downloadBtn.title = 'Download code';
            downloadBtn.className = 'p-1.5 text-slate-400 hover:text-white hover:bg-[#383848] rounded-lg transition-colors flex items-center justify-center';
            downloadBtn.innerHTML = `<span class="material-symbols-outlined text-sm">download</span>`;
            downloadBtn.onclick = () => {
                const blob = new Blob([codeEl.innerText], { type: 'text/plain' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `code_snippet.${lang.toLowerCase() === 'python' ? 'py' : lang.toLowerCase() === 'javascript' ? 'js' : 'txt'}`;
                a.click();
                URL.revokeObjectURL(url);
            };

            const copyBtn = document.createElement('button');
            copyBtn.type = 'button';
            copyBtn.title = 'Copy code';
            copyBtn.className = 'p-1.5 text-slate-400 hover:text-white hover:bg-[#383848] rounded-lg transition-colors flex items-center justify-center';
            copyBtn.innerHTML = `<span class="material-symbols-outlined text-sm">content_copy</span>`;
            copyBtn.onclick = () => {
                navigator.clipboard.writeText(codeEl.innerText);
                const iconSpan = copyBtn.querySelector(".material-symbols-outlined");
                if (iconSpan) {
                    iconSpan.innerText = "check";
                    setTimeout(() => { iconSpan.innerText = "content_copy"; }, 2000);
                }
            };

            btnGroup.appendChild(downloadBtn);
            btnGroup.appendChild(copyBtn);
            header.appendChild(langSpan);
            header.appendChild(btnGroup);

            preEl.parentNode.insertBefore(wrapper, preEl);
            wrapper.appendChild(header);
            wrapper.appendChild(preEl);
            
            preEl.style.margin = '0';
            preEl.style.padding = '16px';
            preEl.style.background = '#15151c';
            preEl.style.overflowX = 'auto';
        });
    }

    function appendMessage(text, sender, msgId) {
        if (!chatStream) return;
        const msgDiv = document.createElement("div");
        msgDiv.id = msgId;
        msgDiv.className = "animate-fade-in group relative mb-6 w-full max-w-3xl mx-auto px-4 shrink-0";

        if (sender === "user") {
            msgDiv.innerHTML = `
                <div class="flex flex-col items-end w-full">
                    <div class="bg-[#282a2c] text-slate-100 px-4 py-3 rounded-2xl max-w-[85%] md:max-w-xl text-sm shadow-sm leading-relaxed ml-auto">
                        ${escapeHTML(text)}
                    </div>
                    <div class="flex items-center gap-1 mt-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pr-1">
                        <button type="button" class="copy-btn p-1.5 text-slate-400 hover:text-white hover:bg-[#282a2c] rounded-lg transition-colors flex items-center" title="Copy text">
                            <span class="material-symbols-outlined text-sm">content_copy</span>
                        </button>
                        <button type="button" class="edit-btn p-1.5 text-slate-400 hover:text-white hover:bg-[#282a2c] rounded-lg transition-colors flex items-center" title="Edit message">
                            <span class="material-symbols-outlined text-sm">edit</span>
                        </button>
                    </div>
                </div>
            `;

            msgDiv.querySelector('.copy-btn').addEventListener('click', function() {
                copyMessageText(text, this);
            });
            msgDiv.querySelector('.edit-btn').addEventListener('click', function() {
                editMessage(msgId, text);
            });

        } else {
            const parsedMarkdown = (typeof marked !== 'undefined' && typeof DOMPurify !== 'undefined') 
                ? DOMPurify.sanitize(marked.parse(text)) 
                : escapeHTML(text);

            msgDiv.innerHTML = `
                <div class="flex items-start gap-3.5 w-full">
                    <div class="text-purple-400 text-base mt-1 shrink-0"><i class="fa-solid fa-circle-nodes"></i></div>
                    <div class="flex-1 space-y-2 overflow-hidden">
                        <div class="text-slate-200 py-1 max-w-full text-sm leading-relaxed markdown-body">
                            ${parsedMarkdown}
                        </div>
                        <div class="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pt-1">
                            <button type="button" class="copy-btn p-1.5 text-slate-400 hover:text-white hover:bg-[#282a2c] rounded-lg transition-colors flex items-center" title="Copy response">
                                <span class="material-symbols-outlined text-sm">content_copy</span>
                            </button>
                            <button type="button" class="refresh-btn p-1.5 text-slate-400 hover:text-white hover:bg-[#282a2c] rounded-lg transition-colors flex items-center" title="Refresh response">
                                <span class="material-symbols-outlined text-sm">refresh</span>
                            </button>
                        </div>
                    </div>
                </div>
            `;

            if (typeof hljs !== 'undefined') {
                msgDiv.querySelectorAll('pre code').forEach((block) => {
                    hljs.highlightElement(block);
                });
            }

            enhanceCodeBlocks(msgDiv);

            msgDiv.querySelector('.copy-btn').addEventListener('click', function() {
                copyMessageText(text, this);
            });
            msgDiv.querySelector('.refresh-btn').addEventListener('click', function() {
                refreshMessage(text, this);
            });
        }
        chatStream.appendChild(msgDiv);
        
        // Only auto-scroll to bottom if user is already near the bottom (allows scrolling up freely)
        const isNearBottom = chatStream.scrollHeight - chatStream.scrollTop - chatStream.clientHeight < 150;
        if (isNearBottom || sender === "user") {
            chatStream.scrollTop = chatStream.scrollHeight;
        }
    }

    function copyMessageText(text, btnElement) {
        navigator.clipboard.writeText(text).then(() => {
            const iconSpan = btnElement.querySelector(".material-symbols-outlined");
            if (!iconSpan) return;
            const originalIcon = iconSpan.innerText;
            iconSpan.innerText = "check";
            setTimeout(() => { iconSpan.innerText = originalIcon; }, 1500);
        });
    }

    function editMessage(msgId, currentText) {
        if (!inputField) return;
        inputField.value = currentText;
        inputField.style.height = "auto";
        inputField.style.height = Math.min(inputField.scrollHeight, 128) + "px";
        inputField.focus();
        
        const element = document.getElementById(msgId);
        if (element) element.remove();
    }

    async function refreshMessage(aiText, btnElement) {
        const iconSpan = btnElement.querySelector(".material-symbols-outlined");
        if (iconSpan) iconSpan.classList.add("animate-spin");
        
        try {
            const response = await fetch("/api/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ 
                    username: currentUser,
                    email: currentUserEmail,
                    history: [{ role: "user", parts: ["Regenerate response"] }] 
                })
            });
            const data = await response.json();
            const newReply = data.response || data.message || aiText;
            
            const parentTextDiv = btnElement.closest('.flex-1')?.querySelector('.markdown-body');
            if (parentTextDiv) {
                parentTextDiv.innerHTML = (typeof marked !== 'undefined' && typeof DOMPurify !== 'undefined')
                    ? DOMPurify.sanitize(marked.parse(newReply))
                    : escapeHTML(newReply);

                if (typeof hljs !== 'undefined') {
                    parentTextDiv.querySelectorAll('pre code').forEach((block) => {
                        hljs.highlightElement(block);
                    });
                }
                enhanceCodeBlocks(parentTextDiv);
            }
        } catch (err) {
            console.error("Refresh error:", err);
        } finally {
            if (iconSpan) iconSpan.classList.remove("animate-spin");
        }
    }

    function appendLoadingIndicator() {
        if (!chatStream) return null;
        const id = "loading-" + Date.now();
        const loadDiv = document.createElement("div");
        loadDiv.id = id;
        loadDiv.className = "animate-fade-in w-full max-w-3xl mx-auto px-4 mb-4 shrink-0";
        loadDiv.innerHTML = `
            <div class="flex items-start gap-3.5 w-full">
                <div class="text-purple-400 text-base mt-1"><i class="fa-solid fa-circle-nodes"></i></div>
                <div class="flex items-center gap-1.5 py-2">
                    <div class="w-1.5 h-1.5 bg-gradient-to-r from-purple-400 to-purple-600 rounded-full animate-random-drift-1"></div>
                    <div class="w-1.5 h-1.5 bg-gradient-to-r from-purple-400 to-purple-600 rounded-full animate-random-drift-2"></div>
                    <div class="w-1.5 h-1.5 bg-gradient-to-r from-purple-400 to-purple-600 rounded-full animate-random-drift-3"></div>
                </div>
            </div>
        `;
        chatStream.appendChild(loadDiv);
        chatStream.scrollTop = chatStream.scrollHeight;
        return id;
    }

    function removeLoadingIndicator(id) {
        const element = document.getElementById(id);
        if (element) element.remove();
    }

    async function saveToSupabase(userQuery, aiResponse) {
        let activeChatId = localStorage.getItem("doxa_active_chat_id") || ('chat_' + Date.now());
        localStorage.setItem("doxa_active_chat_id", activeChatId);

        try {
            await fetch("/api/save-chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    email: currentUserEmail,
                    chat_id: activeChatId,
                    title: userQuery,
                    query: userQuery,
                    reply: aiResponse
                })
            });
            loadChatHistory();
        } catch (err) {
            console.error("Failed to sync chat to Supabase:", err);
        }
    }

    async function loadChatHistory() {
        if (!currentUserEmail) return;
        try {
            const response = await fetch(`/api/get-chats?email=${encodeURIComponent(currentUserEmail)}`);
            const data = await response.json();
            if (data.success && data.chats) {
                renderSidebarRecents(data.chats);
            }
        } catch (err) {
            console.error("Failed to load chat history from Supabase:", err);
        }
    }

    function renderSidebarRecents(history) {
        if (!recentsContainer) return;

        if (!history || history.length === 0) {
            recentsContainer.innerHTML = `<p class="text-xs text-slate-500 px-3 py-2 italic animate-fade-in">No recent chats</p>`;
            return;
        }

        recentsContainer.innerHTML = "";
        
        const pinnedItems = history.filter(item => item.pinned).reverse();
        const unpinnedItems = history.filter(item => !item.pinned).reverse();

        [...pinnedItems, ...unpinnedItems].forEach(item => {
            const displayTitle = item.title || item.query || "Chat Session";
            const truncatedTitle = displayTitle.length > 22 ? displayTitle.substring(0, 22) + "..." : displayTitle;
            
            const recentItem = document.createElement("div");
            recentItem.className = "recent-item group relative flex justify-between items-center px-3 py-2 rounded-xl text-xs text-slate-300 hover:bg-[#282a2c] cursor-pointer transition-all duration-200 animate-fade-in";
            recentItem.setAttribute("data-title", displayTitle);
            
            recentItem.innerHTML = `
                <div class="flex items-center gap-2.5 flex-1 truncate select-none">
                    ${item.pinned ? '<i class="fa-solid fa-thumbtack text-purple-400 text-[10px]"></i>' : ''}
                    <span class="truncate transition-colors duration-150 group-hover:text-white">${escapeHTML(truncatedTitle)}</span>
                </div>
                <button type="button" class="options-btn text-slate-500 hover:text-white px-1.5 py-1 rounded-lg opacity-0 group-hover:opacity-100 transition-all duration-200 hover:bg-[#333537]">
                    <i class="fa-solid fa-ellipsis-vertical text-xs"></i>
                </button>
            `;

            recentItem.addEventListener("click", (e) => {
                if (e.target.closest(".options-btn") || e.target.closest("#active-dropdown")) return;
                
                localStorage.setItem("doxa_active_chat_id", item.chat_id || item.id);

                if (welcomeContainer) welcomeContainer.classList.add("hidden");
                if (chatStream) {
                    chatStream.classList.remove("hidden");
                    chatStream.style.justifyContent = "flex-start";
                    chatStream.innerHTML = "";
                }
                appendMessage(item.query, "user", (item.chat_id || item.id) + "_u");
                appendMessage(item.reply, "ai", (item.chat_id || item.id) + "_a");
                if (window.innerWidth < 768) toggleSidebar();
            });

            const optionsBtn = recentItem.querySelector(".options-btn");
            if (optionsBtn) {
                optionsBtn.addEventListener("click", (e) => {
                    e.stopPropagation();
                    closeAllDropdowns();
                    showDropdownMenu(e, item);
                });
            }

            recentsContainer.appendChild(recentItem);
        });
    }

    function showDropdownMenu(event, chatItem) {
        const existingMenu = document.getElementById("active-dropdown");
        if (existingMenu) existingMenu.remove();

        const chatId = chatItem.chat_id || chatItem.id;
        const menu = document.createElement("div");
        menu.id = "active-dropdown";
        menu.className = "absolute right-4 bg-[#1e1f20] border border-slate-700/80 rounded-xl shadow-2xl z-50 py-1.5 w-36 text-xs text-slate-200 backdrop-blur-md";
        
        menu.innerHTML = `
            <button type="button" class="pin-action w-full text-left px-3.5 py-2 hover:bg-[#282a2c] transition-colors flex items-center gap-2.5">
                <i class="fa-solid fa-thumbtack text-purple-400"></i> ${chatItem.pinned ? 'Unpin' : 'Pin'}
            </button>
            <button type="button" class="rename-action w-full text-left px-3.5 py-2 hover:bg-[#282a2c] transition-colors flex items-center gap-2.5">
                <i class="fa-solid fa-pen text-slate-400"></i> Rename
            </button>
            <button type="button" class="delete-action w-full text-left px-3.5 py-2 hover:bg-[#282a2c] transition-colors text-red-400 flex items-center gap-2.5">
                <i class="fa-solid fa-trash"></i> Delete
            </button>
        `;

        const rect = event.currentTarget.getBoundingClientRect();
        menu.style.top = (rect.bottom + window.scrollY) + "px";
        menu.style.left = (rect.left - 90) + "px";

        document.body.appendChild(menu);

        menu.querySelector(".pin-action").addEventListener("click", () => { togglePinChat(chatId); menu.remove(); });
        menu.querySelector(".rename-action").addEventListener("click", () => { renameChat(chatId); menu.remove(); });
        menu.querySelector(".delete-action").addEventListener("click", () => { deleteChat(chatId); menu.remove(); });

        setTimeout(() => {
            window.addEventListener("click", (e) => {
                if (!e.target.closest("#active-dropdown")) closeAllDropdowns();
            }, { once: true });
        }, 10);
    }

    function closeAllDropdowns() {
        const menu = document.getElementById("active-dropdown");
        if (menu) menu.remove();
    }

    async function togglePinChat(chatId) {
        try {
            await fetch("/api/pin-chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: currentUserEmail, chat_id: chatId })
            });
            loadChatHistory();
        } catch (err) {
            console.error("Error pinning chat:", err);
        }
    }

    async function renameChat(chatId) {
        const newTitle = prompt("Enter new chat title:");
        if (newTitle && newTitle.trim() !== "") {
            try {
                await fetch("/api/rename-chat", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email: currentUserEmail, chat_id: chatId, title: newTitle.trim() })
                });
                loadChatHistory();
            } catch (err) {
                console.error("Error renaming chat:", err);
            }
        }
    }

    async function deleteChat(chatId) {
        try {
            await fetch("/api/delete-chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: currentUserEmail, chat_id: chatId })
            });

            if (localStorage.getItem("doxa_active_chat_id") === chatId) {
                localStorage.removeItem("doxa_active_chat_id");
                if (chatStream) {
                    chatStream.innerHTML = "";
                    chatStream.classList.add("hidden");
                }
                if (welcomeContainer) welcomeContainer.classList.remove("hidden");
            }
            loadChatHistory();
        } catch (err) {
            console.error("Error deleting chat:", err);
        }
    }

    function escapeHTML(str) {
        if (!str) return "";
        return str.replace(/[&<>'"]/g, 
            tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
        );
    }

    if (sendBtn) {
        sendBtn.addEventListener("click", () => handleSend());
    }

    if (inputField) {
        inputField.addEventListener("keydown", function(e) {
            if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
            }
        });
    }

    // ==========================================
    // SPEECH-TO-TEXT INTEGRATION
    // ==========================================
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition && inputField) {
        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        const inputWrapper = inputField.closest(".bg-\\[\\#1e1f20\\]") || inputField.parentElement;
        if (inputWrapper) {
            const micBtn = document.createElement("button");
            micBtn.type = "button";
            micBtn.id = "mic-speech-btn";
            micBtn.title = "Use microphone";
            micBtn.className = "p-2 text-slate-400 hover:text-white hover:bg-[#282a2c] rounded-full transition-colors flex items-center justify-center shrink-0";
            micBtn.innerHTML = `<span class="material-symbols-outlined text-lg">mic</span>`;

            if (sendBtn && sendBtn.parentElement) {
                sendBtn.parentElement.insertBefore(micBtn, sendBtn);
            } else {
                inputWrapper.appendChild(micBtn);
            }

            let isRecording = false;

            micBtn.addEventListener("click", () => {
                if (isRecording) {
                    recognition.stop();
                } else {
                    try {
                        recognition.start();
                    } catch (err) {
                        console.error("Speech recognition start error:", err);
                    }
                }
            });

            recognition.onstart = () => {
                isRecording = true;
                micBtn.classList.add("text-red-400", "animate-pulse", "bg-[#282a2c]");
                micBtn.title = "Listening... Click to stop";
                const iconSpan = micBtn.querySelector(".material-symbols-outlined");
                if (iconSpan) iconSpan.innerText = "mic_none";
            };

            recognition.onresult = (event) => {
                let finalTranscript = "";
                for (let i = event.resultIndex; i < event.results.length; ++i) {
                    if (event.results[i].isFinal) {
                        finalTranscript += event.results[i][0].transcript;
                    }
                }

                if (finalTranscript) {
                    inputField.value = (inputField.value ? inputField.value + " " : "") + finalTranscript;
                    inputField.style.height = "auto";
                    inputField.style.height = Math.min(inputField.scrollHeight, 128) + "px";
                }
            };

            recognition.onerror = (event) => {
                console.error("Speech recognition error:", event.error);
                stopRecordingState();
            };

            recognition.onend = () => {
                stopRecordingState();
            };

            function stopRecordingState() {
                isRecording = false;
                micBtn.classList.remove("text-red-400", "animate-pulse", "bg-[#282a2c]");
                micBtn.title = "Use microphone";
                const iconSpan = micBtn.querySelector(".material-symbols-outlined");
                if (iconSpan) iconSpan.innerText = "mic";
            }
        }
    }
});