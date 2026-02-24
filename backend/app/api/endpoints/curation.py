"""
# === 기존 하드코딩 랜덤 로직 주석 처리 ===
import random
from fastapi import APIRouter
from typing import List, Dict, Any

router = APIRouter(
    prefix="/curation",
    tags=["curation"]
)

GENRES = ["실시간 추천 채널", "VOD", "키즈", "영화", "스포츠", "쇼핑"]
BASE_VIDEO_IDS = [
    "jfKfPfyJRdk", "dQw4w9WgXcQ", "3JZ_D3ELwOQ", "V-_O7nl0Ii0", "JGwWNGJdvx8", 
    "9bZkp7q19f0", "fJ9rUzIMcZQ", "YQHsXMglC9A", "kXYiU_JCYtU", "CevxZvSJLk8", 
    "L_jWHffIx5E", "uelHwf8o7_U", "RgKAFK5djSk", "kJQP7kiw5Fk", "OPf0YbXqDm0",
    "LXb3EKWsInQ", "C0DPdy98e4c", "2ZIpFytCSVc", "b9CdCEE590A", "UprcpdwuwCg"
]

YOUTUBE_IDS = {genre: random.sample(BASE_VIDEO_IDS, 15) for genre in GENRES}

def _generate_products(genre: str, channel_index: int, total_products: int = 4) -> List[Dict[str, Any]]:
    return [
        {
            "id": f"prod_{genre}_{channel_index}_{i+1}",
            "name": f"{genre} 연관 추천 상품 {i+1}",
            "price": random.randint(1, 10) * 10000 + random.randint(0, 9) * 1000,
            "image": f"https://picsum.photos/seed/{genre}{channel_index}{i}/300/300",
            "qr_url": f"https://example.com/checkout/prod_{genre}_{channel_index}_{i+1}"
        }
        for i in range(total_products)
    ]

@router.get("/{genre}")
def get_curation_by_genre(genre: str):
    if genre not in GENRES:
        genre = "실시간 추천 채널"
    videos = YOUTUBE_IDS[genre]
    selected_videos = random.sample(videos, 5)
    channels = []
    for idx, video_id in enumerate(selected_videos):
        channels.append({
            "id": f"chan_{genre}_{idx+1}",
            "title": f"[{genre}] 추천 채널 {idx+1}",
            "youtube_id": video_id,
            "products": _generate_products(genre, idx+1)
        })
    return {"genre": genre, "channels": channels}
# ============================================
"""

import random
from fastapi import APIRouter
from typing import List, Dict, Any

router = APIRouter(
    prefix="/curation",
    tags=["curation"]
)

GENRES = ["실시간 추천 채널", "VOD", "키즈", "영화", "스포츠", "쇼핑"]

# 30개의 안전한 유튜브 ID 풀 (중복 허용하여 30개 채우기)
BASE_VIDEO_IDS = [
    "jfKfPfyJRdk", "dQw4w9WgXcQ", "3JZ_D3ELwOQ", "V-_O7nl0Ii0", "JGwWNGJdvx8", 
    "9bZkp7q19f0", "fJ9rUzIMcZQ", "YQHsXMglC9A", "kXYiU_JCYtU", "CevxZvSJLk8", 
    "L_jWHffIx5E", "uelHwf8o7_U", "RgKAFK5djSk", "kJQP7kiw5Fk", "OPf0YbXqDm0",
    "LXb3EKWsInQ", "C0DPdy98e4c", "2ZIpFytCSVc", "b9CdCEE590A", "UprcpdwuwCg",
    "Wch3gJG2IG4", "ScMzIvxBSi4", "mWRsgZuwf_8", "XqZsoesa55w", "tpeZaZ89hGc",
    "wnHW6o8WMas", "V-_O7nl0Ii0", "jfKfPfyJRdk", "dQw4w9WgXcQ", "3JZ_D3ELwOQ"
]

ALL_CHANNELS = []
channel_counter = 0

def _generate_global_products(channel_index: int) -> List[Dict[str, Any]]:
    return [
        {
            "id": f"prod_global_{channel_index}_{i+1}",
            "name": f"채널 {channel_index}번 방송 상품 {i+1}",
            "price": random.randint(1, 10) * 10000 + random.randint(0, 9) * 1000,
            "image": f"https://picsum.photos/seed/global{channel_index}{i}/300/300",
            "qr_url": f"https://example.com/checkout/prod_global_{channel_index}_{i+1}"
        }
        for i in range(4)
    ]

# 6개 장르 * 5개 씩 = 30개의 '절대 채널 번호' (Global Channel) 구축
# 채널 번호를 순서대로 배정하되, 각 번호에 부여되는 장르를 랜덤으로 섞어 인접 채널이 전혀 다른 장르가 되도록 합니다.
genre_pool = []
for genre in GENRES:
    genre_pool.extend([genre] * 5)

random.shuffle(genre_pool)

for idx, genre in enumerate(genre_pool):
    ALL_CHANNELS.append({
        "id": f"global_chan_{idx + 1}",
        "global_index": idx,        # 0 ~ 29 (인덱스용)
        "channel_number": idx + 1,  # 1 ~ 30 (표시용)
        "genre": genre,
        "title": f"[채널 {idx + 1}] {genre} 라이브",
        "youtube_id": BASE_VIDEO_IDS[idx],
        "products": _generate_global_products(idx + 1)
    })

@router.get("/all")
def get_all_channels():
    # 프론트엔드가 '절대 채널 지도'를 그릴 수 있도록 30개 전체 리스트 제공
    return {"channels": ALL_CHANNELS}

@router.get("/{genre}")
def get_curation_by_genre(genre: str):
    # 잘못된 장르 요청 시 기본 장르 지정
    if genre not in GENRES:
        genre = "실시간 추천 채널"
        
    # 해당 장르에 속하는 고유 채널들만 필터링
    genre_channels = [ch for ch in ALL_CHANNELS if ch["genre"] == genre]
    
    # 5개의 절대 채널 중 3개를 무작위 셔플해서 "추천"으로 제공 (순서도 섞임)
    random_picks = random.sample(genre_channels, min(5, len(genre_channels)))
    
    return {
        "genre": genre,
        "channels": random_picks
    }
