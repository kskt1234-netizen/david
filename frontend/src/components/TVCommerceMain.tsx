"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { Product, RecommendedChannel } from "@/types";
import { useCurationFocus } from "@/hooks/useCurationFocus";

interface CurationChannel extends RecommendedChannel {
    youtube_id: string;
    products: Product[];
    global_index: number;
    channel_number: number;
    genre: string;
}

import Sidebar from "@/components/tv/Sidebar";
import ShoppingRow from "@/components/tv/ShoppingRow";
import PurchaseModal from "@/components/common/PurchaseModal";
import ConsultModal from "@/components/common/ConsultModal";
import SeamlessVideoPlayer from "@/components/SeamlessVideoPlayer";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const ALL_MENUS = ["실시간 추천 채널", "VOD", "키즈", "영화", "스포츠", "쇼핑"];

export default function TVCommerceMain({ defaultGenre = "실시간 추천 채널" }: { defaultGenre?: string }) {
    const [globalChannels, setGlobalChannels] = useState<CurationChannel[]>([]);
    const [channels, setChannels] = useState<CurationChannel[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [isSidebarVisible, setIsSidebarVisible] = useState(true);

    const [modalProduct, setModalProduct] = useState<Product | null>(null);
    const [isChannelMode, setIsChannelMode] = useState(false);
    const [showOSD, setShowOSD] = useState(false);
    const [channelModeIndex, setChannelModeIndex] = useState(0);

    // Instead of syncing hooks, just keep track of active genre directly via the focus state hook which we control.
    const isModalOpen = modalProduct !== null;
    const closeModal = useCallback(() => setModalProduct(null), []);

    const videoIndexRef = useRef(0);

    const { focus, setFocus } = useCurationFocus({
        menuCount: ALL_MENUS.length,
        channelCount: channels.length || 1,
        productCount: channels.length > 0 ? channels[0].products.length : 0,
        isSidebarVisible,
        onEnterProduct: (idx: number) => {
            const p = channels[videoIndexRef.current]?.products;
            if (p && p[idx]) setModalProduct(p[idx]);
        },
        onEnterVideo: (idx: number) => {
            const selected = channels[idx];
            if (selected) {
                setChannelModeIndex(selected.global_index);
            }
            setIsChannelMode(true);
            setShowOSD(true);
        },
        isTrapped: isModalOpen || isChannelMode,
    });

    videoIndexRef.current = focus.videoIndex;

    const activeGenre = ALL_MENUS[focus.sidebarIndex] || defaultGenre;

    // Fetch global channels ONCE
    useEffect(() => {
        fetch(`${API_BASE}/api/v1/curation/all`)
            .then(r => r.json())
            .then(data => {
                const mappedGlobal = data.channels.map((ch: any) => ({
                    id: ch.id,
                    title: ch.title,
                    desc: `${ch.genre} 장르 방송중! (채널 ${ch.channel_number}번)`,
                    badge: "LIVE",
                    bg: "#050510",
                    youtube_id: ch.youtube_id,
                    products: ch.products,
                    global_index: ch.global_index,
                    channel_number: ch.channel_number,
                    genre: ch.genre
                }));
                setGlobalChannels(mappedGlobal);
            });
    }, []);

    // Fetch data
    useEffect(() => {
        fetch(`${API_BASE}/api/v1/curation/${encodeURIComponent(activeGenre)}`)
            .then((r) => {
                if (!r.ok) throw new Error(`HTTP ${r.status}`);
                return r.json();
            })
            .then((d: any) => {
                const mappedChannels: CurationChannel[] = d.channels.map((ch: any, i: number) => ({
                    id: ch.id,
                    title: ch.title,
                    desc: `${activeGenre} 추천 채널! (고유 번호: ${ch.channel_number}번) 엔터(Enter)를 누르면 전체 화면으로 전환됩니다.`,
                    badge: "LIVE",
                    bg: "#050510",
                    youtube_id: ch.youtube_id,
                    products: ch.products,
                    global_index: ch.global_index,
                    channel_number: ch.channel_number,
                    genre: ch.genre
                }));
                setChannels(mappedChannels);
            })
            .catch((e) => setError(String(e)))
            .finally(() => setLoading(false));
    }, [activeGenre]);

    // Reset video index to 0 when genre changes
    const prevGenre = useRef(activeGenre);
    useEffect(() => {
        if (prevGenre.current !== activeGenre) {
            setFocus(prev => ({ ...prev, videoIndex: 0 }));
            prevGenre.current = activeGenre;
        }
    }, [activeGenre, setFocus]);

    // Auto slide channel index every 10s
    const timerRef = useRef<NodeJS.Timeout | null>(null);
    useEffect(() => {
        if (timerRef.current) clearInterval(timerRef.current);
        if (!isModalOpen && !isChannelMode && focus.zone === "video") {
            timerRef.current = setInterval(() => {
                setFocus(prev => ({ ...prev, videoIndex: (prev.videoIndex + 1) % channels.length }));
            }, 10000);
        }
        return () => {
            if (timerRef.current) clearInterval(timerRef.current);
        }
    }, [focus.zone, isModalOpen, isChannelMode, channels.length, setFocus]);

    // Trap handlers for escape / back and seamless channel switching in channel mode
    useEffect(() => {
        let osdTimer: NodeJS.Timeout;

        // OSD 가 켜져있으면 3초 뒤에 끈다.
        if (showOSD && isChannelMode) {
            osdTimer = setTimeout(() => {
                setShowOSD(false);
            }, 3000);
        }

        const onKey = (e: KeyboardEvent) => {
            if (isChannelMode) {
                if (e.key === "Enter") {
                    setShowOSD(true);
                } else if (e.key === "Escape" || e.key === "Backspace") {
                    setIsChannelMode(false);
                    setShowOSD(false);
                } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                    setChannelModeIndex((prev) => prev > 0 ? prev - 1 : globalChannels.length - 1);
                    setShowOSD(true);
                } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                    setChannelModeIndex((prev) => prev < globalChannels.length - 1 ? prev + 1 : 0);
                    setShowOSD(true);
                }
            }
            if (!isModalOpen && !isChannelMode) {
                if (e.key === "b" || e.key === "B") {
                    setIsSidebarVisible((v) => !v);
                }
            }
        };
        window.addEventListener("keydown", onKey);
        return () => {
            window.removeEventListener("keydown", onKey);
            if (osdTimer) clearTimeout(osdTimer);
        }
    }, [isChannelMode, isModalOpen, channels.length, setFocus, showOSD]);

    if (loading && channels.length === 0) {
        return <div className="flex items-center justify-center w-screen h-screen bg-tv-bg text-white">Loading...</div>;
    }

    const channel = isChannelMode
        ? (globalChannels[channelModeIndex] || globalChannels[0])
        : (channels[focus.videoIndex] || channels[0]);
    const isVideoFocused = focus.zone === "video";
    const showLeftArrow = focus.videoIndex > 0;
    const showRightArrow = focus.videoIndex < channels.length - 1;

    return (
        <div className="flex w-screen h-screen overflow-hidden bg-tv-bg">
            {/* ── Area 1: Sidebar ── */}
            <div
                className="shrink-0 overflow-hidden h-full z-10"
                style={{
                    width: isSidebarVisible && !isChannelMode ? "14rem" : "0",
                    transition: "width 0.35s cubic-bezier(0.4, 0, 0.2, 1)",
                }}
            >
                <Sidebar
                    menus={ALL_MENUS}
                    activeIndex={focus.sidebarIndex}
                    isSectionFocused={focus.zone === "sidebar"}
                />
            </div>

            {/* ── Right column ── */}
            <div className="flex-1 flex flex-col min-w-0 p-4 gap-3 h-full overflow-hidden z-10">

                {/* ── Area 2: Curation Video Area ── */}
                <div className="flex-1 min-h-0 relative">

                    <div
                        className={
                            isChannelMode
                                ? "fixed inset-0 z-50 bg-black"
                                : "relative w-full h-full rounded-2xl overflow-hidden"
                        }
                        style={
                            isChannelMode
                                ? {}
                                : {
                                    transition: "box-shadow 0.3s ease, transform 0.3s ease",
                                    boxShadow: isVideoFocused
                                        ? "0 0 0 2px rgba(0,230,118,0.5), 0 0 60px rgba(0,230,118,0.10), 0 8px 40px rgba(0,0,0,0.6)"
                                        : "0 8px 40px rgba(0,0,0,0.6)",
                                }
                        }
                    >
                        {/* BACKGROUND PLAYER */}
                        <div className="absolute inset-0 bg-black">
                            {globalChannels.length > 0 && channels.length > 0 && (
                                <SeamlessVideoPlayer
                                    channels={globalChannels as any}
                                    currentIndex={isChannelMode ? channelModeIndex : (channels[focus.videoIndex]?.global_index || 0)}
                                    isChannelMode={isChannelMode}
                                    preloadIndices={channels.map(c => c.global_index)}
                                />
                            )}
                        </div>

                        {/* UI OVERLAY (Fade out when in channel mode) */}
                        <div className={`absolute inset-0 transition-opacity duration-700 pointer-events-none ${isChannelMode ? 'opacity-0' : 'opacity-100'}`}>
                            {/* ── Cinematic vignette layers ── */}
                            <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-transparent to-black/40" />
                            <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/90" />

                            {/* ── Subtle scan-line texture ── */}
                            <div
                                className="absolute inset-0 opacity-[0.05]"
                                style={{
                                    backgroundImage:
                                        "repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(255,255,255,1) 2px, rgba(255,255,255,1) 3px)",
                                }}
                            />

                            {/* ── Content ── */}
                            {channel && (
                                <div className="relative z-10 h-full flex flex-col justify-between p-8 pt-6">
                                    {/* Top: live badge */}
                                    <div className="flex items-center gap-3">
                                        {channel.badge && (
                                            <span className="flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold text-white bg-red-600">
                                                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                                                {channel.badge}
                                            </span>
                                        )}
                                        <span className="text-white/80 text-sm font-light tracking-wide shadow-black drop-shadow-md">
                                            {channel.title}
                                        </span>
                                    </div>

                                    {/* Center: main title */}
                                    <div className="flex items-center justify-center">
                                        <div className="text-center">
                                            <div className="text-8xl mb-6 drop-shadow-2xl select-none">📺</div>
                                            <h2
                                                className="text-white font-bold tracking-tight drop-shadow-2xl"
                                                style={{ fontSize: "clamp(1.8rem, 3vw, 3rem)", textShadow: "0 4px 20px rgba(0,0,0,0.8)" }}
                                            >
                                                {channel.title}
                                            </h2>
                                            <p className="text-white/90 text-lg mt-3 font-medium tracking-wide drop-shadow-md bg-black/30 px-4 py-1.5 rounded-full inline-block">
                                                {channel.desc}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Bottom: pagination + hint */}
                                    <div className="flex flex-col items-center gap-3">
                                        <div className="flex items-center gap-2">
                                            {channels.map((_, i) => (
                                                <span
                                                    key={i}
                                                    className="block h-[3px] rounded-full"
                                                    style={{
                                                        width: i === focus.videoIndex ? "2rem" : "0.5rem",
                                                        background:
                                                            i === focus.videoIndex
                                                                ? "rgba(0,230,118,0.9)"
                                                                : "rgba(255,255,255,0.4)",
                                                        transition: "width 0.35s ease, background 0.35s ease",
                                                    }}
                                                />
                                            ))}
                                        </div>
                                        <p
                                            className="text-white/60 text-sm font-medium tracking-wider drop-shadow-md"
                                            style={{
                                                opacity: isVideoFocused ? 1 : 0,
                                                transition: "opacity 0.3s ease",
                                            }}
                                        >
                                            ← → 추천 전환 &nbsp;·&nbsp; ↓ 쇼핑 목록 &nbsp;·&nbsp; <span className="text-[#00e676] font-bold">Enter</span> <b>{channel?.channel_number}번</b> 채널 입장
                                        </p>
                                    </div>
                                </div>
                            )}

                            {/* ── Left Arrow ── */}
                            {showLeftArrow && (
                                <div className="absolute left-5 top-1/2 -translate-y-1/2 z-20">
                                    <div
                                        className="w-14 h-14 rounded-full flex items-center justify-center text-white text-3xl font-thin bg-black/40 backdrop-blur-md"
                                        style={{
                                            border: isVideoFocused
                                                ? "1.5px solid rgba(0,230,118,0.5)"
                                                : "1.5px solid rgba(255,255,255,0.15)",
                                            boxShadow: isVideoFocused ? "0 0 14px rgba(0,230,118,0.2)" : "none",
                                        }}
                                    >
                                        ‹
                                    </div>
                                </div>
                            )}

                            {/* ── Right Arrow ── */}
                            {showRightArrow && (
                                <div className="absolute right-5 top-1/2 -translate-y-1/2 z-20">
                                    <div
                                        className="w-14 h-14 rounded-full flex items-center justify-center text-white text-3xl font-thin bg-black/40 backdrop-blur-md"
                                        style={{
                                            border: isVideoFocused
                                                ? "1.5px solid rgba(0,230,118,0.5)"
                                                : "1.5px solid rgba(255,255,255,0.15)",
                                            boxShadow: isVideoFocused ? "0 0 14px rgba(0,230,118,0.2)" : "none",
                                        }}
                                    >
                                        ›
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* ── Channel Mode OSD (On-Screen Display) ── */}
                        <div className={`absolute top-10 left-10 z-50 flex flex-col gap-4 transition-opacity duration-1000 ${isChannelMode && showOSD ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
                            {/* Channel Info Panel */}
                            {channel && (
                                <div className="flex items-center gap-5 bg-gradient-to-r from-black/90 to-black/20 pr-12 pl-6 py-4 rounded-2xl backdrop-blur-md border-l-[5px] border-[#00E676] shadow-2xl">
                                    <span className="text-6xl font-black italic text-white/20 select-none">
                                        {(channel.channel_number || 1).toString().padStart(2, '0')}
                                    </span>
                                    <div className="flex flex-col">
                                        <span className="text-[#00E676] font-extrabold text-lg tracking-widest">{channel.genre || activeGenre}</span>
                                        <span className="text-white text-2xl font-bold tracking-tight drop-shadow-md mt-1">
                                            {channel.title}
                                        </span>
                                    </div>
                                </div>
                            )}

                            {/* Escape Hint */}
                            <div className="bg-black/60 text-white/70 px-5 py-2 rounded-full backdrop-blur-md text-sm font-medium w-max shadow-lg ml-2 border border-white/10">
                                <b>좌우(위아래)</b> 채널 변경 &nbsp; | &nbsp; <b>뒤로가기</b>(Backspace) 메뉴 복귀
                            </div>
                        </div>
                    </div>
                </div>

                {/* ── Area 3: ShoppingRow ── */}
                <div
                    className={`shrink-0 transition-opacity duration-300 ${isChannelMode ? 'opacity-0 h-0 overflow-hidden' : 'opacity-100 h-[208px]'}`}
                >
                    <div className="w-full h-full bg-[#050510]/80 rounded-2xl backdrop-blur-xl p-3 border border-white/5">
                        {channel?.products?.length > 0 && (
                            <ShoppingRow
                                products={channel.products}
                                focusedIndex={focus.shoppingIndex}
                                isFocused={focus.zone === "shopping"}
                            />
                        )}
                    </div>
                </div>
            </div>

            {/* ── Zone indicator ── */}
            <div
                className={`fixed top-3 right-4 z-30 flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] transition-opacity duration-500 ${isChannelMode ? 'opacity-0' : 'opacity-100'}`}
                style={{
                    background: "rgba(0,0,0,0.55)",
                    border: "1px solid rgba(255,255,255,0.1)",
                    backdropFilter: "blur(8px)",
                    color: "#7070a0",
                }}
            >
                <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{
                        background:
                            focus.zone === "video"
                                ? "#00e676"
                                : focus.zone === "shopping"
                                    ? "#fb923c"
                                    : "#00b0ff",
                        boxShadow: `0 0 6px ${focus.zone === "video"
                            ? "rgba(0,230,118,0.8)"
                            : focus.zone === "shopping"
                                ? "rgba(251,146,60,0.8)"
                                : "rgba(0,176,255,0.8)"
                            }`,
                    }}
                />
                <span>
                    {activeGenre}
                    {!isSidebarVisible && " · 전체화면"}
                </span>
            </div>

            {/* ── Modals ── */}
            {modalProduct &&
                (modalProduct.price >= 200_000 ? (
                    <ConsultModal product={modalProduct} onClose={closeModal} />
                ) : (
                    <PurchaseModal product={modalProduct} onClose={closeModal} />
                ))}
        </div>
    );
}
