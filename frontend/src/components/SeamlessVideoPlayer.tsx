"use client";

import React, { useEffect, useRef, useState, useCallback } from 'react';
import YouTube, { YouTubeEvent, YouTubeProps } from 'react-youtube';

interface Channel {
    id: string;
    youtube_id: string;
    title: string;
}

interface SeamlessVideoPlayerProps {
    channels: Channel[];
    currentIndex: number;
    isChannelMode: boolean; // true means playing unmuted in full screen
    preloadIndices?: number[]; // Curation 모드일 때 미리 로딩해둘 인덱스들
}

export default function SeamlessVideoPlayer({ channels, currentIndex, isChannelMode, preloadIndices }: SeamlessVideoPlayerProps) {
    const playersRef = useRef<{ [key: string]: any }>({});
    const [readyPlayers, setReadyPlayers] = useState<Set<string>>(new Set());

    // 스마트 Cascading Load: 아무거나 마운트하지 않고 필요한 인덱스만 큐에 넣고 순차 로딩
    const [mountQueue, setMountQueue] = useState<number[]>([]);
    const [mountedIndices, setMountedIndices] = useState<Set<number>>(new Set());

    // 재생 대상이 바뀌면 우선순위 큐를 빌드합니다.
    useEffect(() => {
        const queue: number[] = [];
        queue.push(currentIndex); // 1순위: 현재 포커스된 영상

        if (isChannelMode) {
            // 채널 모드: 좌/우 방향키를 대비해 앞뒤 1개씩만 큐에 넣기
            if (currentIndex < channels.length - 1) queue.push(currentIndex + 1);
            if (currentIndex > 0) queue.push(currentIndex - 1);
            else queue.push(channels.length - 1); // 롤백
        } else if (preloadIndices) {
            // 큐레이션 모드: 프리로드 리스트에 있는 5개를 순서대로 큐에 넣기
            preloadIndices.forEach(idx => queue.push(idx));
        }

        // 중복 제거 및 이미 준비 완료된(ready) 영상은 큐에서 제외하여 교착(Stuck) 방지
        const uniqueQueue = Array.from(new Set(queue)).filter(idx => {
            const ch = channels[idx];
            return ch && !readyPlayers.has(ch.youtube_id);
        });
        setMountQueue(uniqueQueue);
    }, [currentIndex, isChannelMode, preloadIndices, channels.length, readyPlayers]);

    // 큐(Queue) 처리: 큐에 항목이 있으면 맨 앞(0번) 인덱스를 마운트 리스트에 넣는다.
    useEffect(() => {
        if (mountQueue.length > 0) {
            const nextToMount = mountQueue[0];
            setMountedIndices(prev => new Set(prev).add(nextToMount));
        }
    }, [mountQueue]);

    // 채널 리스트(장르)가 통째로 바뀌면 상태 초기화
    useEffect(() => {
        setMountedIndices(new Set());
        setReadyPlayers(new Set());
        playersRef.current = {};
    }, [channels]);

    const onReady = useCallback((event: YouTubeEvent, youtubeId: string) => {
        playersRef.current[youtubeId] = event.target;
        setReadyPlayers(prev => new Set(prev).add(youtubeId));

        // 로딩 완료 -> 큐에서 첫 번째 항목 빼고 다음 항목으로 넘기기 (Cascading 마법)
        setMountQueue(prev => prev.slice(1));

        // Start all muted initially to buffer
        event.target.mute();
        event.target.playVideo();
    }, []);

    const onStateChange = useCallback((event: YouTubeEvent, youtubeId: string) => {
        // If ended, loop it manually if needed
        if (event.data === (window as any).YT?.PlayerState?.ENDED) {
            event.target.playVideo();
        }
    }, []);

    useEffect(() => {
        channels.forEach((channel, idx) => {
            const player = playersRef.current[channel.youtube_id];
            const isReady = readyPlayers.has(channel.youtube_id);

            if (player && isReady) {
                try {
                    // StrictMode 등에서 iframe이 이미 날아간 경우 방어
                    if (!player.getIframe || !player.getIframe()) return;

                    if (idx === currentIndex) {
                        // Active channel handling
                        if (isChannelMode) {
                            if (typeof player.unMute === 'function') player.unMute();
                            if (typeof player.setVolume === 'function') player.setVolume(100);
                        } else {
                            if (typeof player.mute === 'function') player.mute();
                        }
                        if (typeof player.getPlayerState === 'function' && player.getPlayerState() !== (window as any).YT?.PlayerState?.PLAYING) {
                            player.playVideo();
                        }
                    } else {
                        // Inactive channel handling
                        if (typeof player.mute === 'function') player.mute();
                        if (typeof player.getPlayerState === 'function' && player.getPlayerState() !== (window as any).YT?.PlayerState?.PLAYING) {
                            player.playVideo();
                        }
                    }
                } catch (e) {
                    console.warn("YouTube player reference err:", e);
                }
            }
        });
    }, [currentIndex, isChannelMode, channels, readyPlayers]);

    const opts: YouTubeProps['opts'] = {
        height: '100%',
        width: '100%',
        playerVars: {
            autoplay: 1,
            controls: 0,
            disablekb: 1,
            fs: 0,
            iv_load_policy: 3,
            modestbranding: 1,
            rel: 0,
            showinfo: 0,
            mute: 1,
            playsinline: 1,
        },
    };

    return (
        <div className="absolute inset-0 w-full h-full bg-black overflow-hidden pointer-events-none">
            {channels.map((channel, idx) => {
                const isActive = idx === currentIndex;
                const isReady = readyPlayers.has(channel.youtube_id);

                // 지능형 마운트 조건: 마운트 리스트 안에 들어있거나, 이미 준비된 경우에만 렌더링
                const shouldMount = mountedIndices.has(idx) || isReady;

                // Loop param needs playlist setup
                const customOpts = {
                    ...opts,
                    playerVars: {
                        ...opts.playerVars,
                        playlist: channel.youtube_id
                    }
                };

                return (
                    <div
                        key={channel.id}
                        className={`absolute inset-0 w-full h-full transition-opacity duration-300 ease-out ${isActive ? 'opacity-100 z-10' : 'opacity-0 z-0'
                            }`}
                    >
                        {/* 썸네일 플레이스홀더: Iframe이 완전히 로딩되기 전까지만 표시하여 블랙스크린 딜레이 방지 */}
                        <img
                            src={`https://img.youtube.com/vi/${channel.youtube_id}/maxresdefault.jpg`}
                            onError={(e) => {
                                // maxresdefault가 없는 경우 hqdefault로 폴백
                                (e.target as HTMLImageElement).src = `https://img.youtube.com/vi/${channel.youtube_id}/hqdefault.jpg`;
                            }}
                            alt=""
                            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${isReady ? 'opacity-0' : 'opacity-100'}`}
                        />

                        {/* Scale up to hide potential black bars / YouTube branding */}
                        {shouldMount && (
                            <div className={`absolute inset-0 w-[120%] h-[120%] -left-[10%] -top-[10%] bg-black transition-opacity duration-300 ${isReady ? 'opacity-100' : 'opacity-0'}`}>
                                <YouTube
                                    videoId={channel.youtube_id}
                                    opts={customOpts}
                                    onReady={(e: YouTubeEvent) => onReady(e, channel.youtube_id)}
                                    onStateChange={(e: YouTubeEvent) => onStateChange(e, channel.youtube_id)}
                                    className="w-full h-full select-none"
                                    iframeClassName="w-full h-full object-cover select-none pointer-events-none"
                                />
                            </div>
                        )}

                        {/* Gradient Dark Overlay (appears only in curation mode) */}
                        <div
                            className={`absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-[#0a0a0a]/50 to-transparent z-20 transition-opacity duration-700 ${isChannelMode ? 'opacity-0' : 'opacity-100'
                                }`}
                        />
                    </div>
                );
            })}
        </div>
    );
}
