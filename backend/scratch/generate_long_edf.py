"""
Pure-Python EDF standard format writer.
Generates a 1.5-hour (5,400 seconds = 90 minutes) valid clinical EDF file.
"""
import numpy as np
from pathlib import Path

def write_pure_edf(duration_seconds: int = 5400, output_path: str = "long_session_5400s_90min.edf"):
    sfreq = 256  # 256 samples per 1-second data record
    num_records = duration_seconds  # 1 record per second
    
    ch_names = [
        "FP1-F7", "F7-T3", "T3-T5", "T5-O1",
        "FP2-F8", "F8-T4", "T4-T6", "T6-O2",
        "FP1-F3", "F3-C3", "C3-P3", "P3-O1",
        "FP2-F4", "F4-C4", "C4-P4", "P4-O2",
        "FZ-CZ", "CZ-PZ", "P7-T7"
    ]
    num_channels = len(ch_names)
    
    header_bytes = 256 + (num_channels * 256)
    
    def pad(text: str, length: int) -> bytes:
        return text.ljust(length).encode("latin-1")[:length]

    header = bytearray()
    header.extend(b"0       ")                                  # 8 bytes: version
    header.extend(pad("EpiCare Patient 001", 80))               # 80 bytes: patient ID
    header.extend(pad("Startdate 28-AUG-2026 Continuous EEG", 80))  # 80 bytes: recording ID
    header.extend(pad("28.08.26", 8))                           # 8 bytes: start date
    header.extend(pad("12.00.00", 8))                           # 8 bytes: start time
    header.extend(pad(str(header_bytes), 8))                    # 8 bytes: header size
    header.extend(b" " * 44)                                    # 44 bytes: reserved
    header.extend(pad(str(num_records), 8))                     # 8 bytes: number of data records
    header.extend(pad("1", 8))                                  # 8 bytes: duration of a record (1.0 sec)
    header.extend(pad(str(num_channels), 4))                    # 4 bytes: number of signals
    
    # 1. Labels (16 bytes each)
    for ch in ch_names:
        header.extend(pad(f"EEG {ch}", 16))
    # 2. Transducer type (80 bytes each)
    for _ in ch_names:
        header.extend(pad("AgAgCl cup electrodes", 80))
    # 3. Physical dimension (8 bytes each)
    for _ in ch_names:
        header.extend(pad("uV", 8))
    # 4. Physical minimum (8 bytes each)
    for _ in ch_names:
        header.extend(pad("-500", 8))
    # 5. Physical maximum (8 bytes each)
    for _ in ch_names:
        header.extend(pad("500", 8))
    # 6. Digital minimum (8 bytes each)
    for _ in ch_names:
        header.extend(pad("-32768", 8))
    # 7. Digital maximum (8 bytes each)
    for _ in ch_names:
        header.extend(pad("32767", 8))
    # 8. Prefiltering (80 bytes each in EDF standard)
    for _ in ch_names:
        header.extend(pad("HP:0.5Hz LP:70Hz", 80))
    # 9. Number of samples in each record (8 bytes each)
    for _ in ch_names:
        header.extend(pad(str(sfreq), 8))
    # 10. Reserved (32 bytes each)
    for _ in ch_names:
        header.extend(b" " * 32)
        
    assert len(header) == header_bytes, f"Header size mismatch: {len(header)} != {header_bytes}"
    
    out_p = Path(output_path)
    print(f"Writing {duration_seconds}s (1.5-hour) EDF file to {out_p}...")
    
    with open(out_p, "wb") as f:
        f.write(header)
        
        chunk_seconds = 60
        rng = np.random.default_rng(42)
        scale = 32767.0 / 500.0
        total_chunks = duration_seconds // chunk_seconds
        
        for chunk_idx in range(total_chunks):
            t_chunk_start = chunk_idx * chunk_seconds
            t_chunk = np.linspace(t_chunk_start, t_chunk_start + chunk_seconds, chunk_seconds * sfreq, endpoint=False)
            
            chunk_data = np.zeros((num_channels, chunk_seconds * sfreq), dtype=np.float32)
            for ch_idx in range(num_channels):
                alpha = 25.0 * np.sin(2 * np.pi * 10.0 * t_chunk + rng.uniform(0, 2*np.pi))
                theta = 15.0 * np.sin(2 * np.pi * 6.0 * t_chunk + rng.uniform(0, 2*np.pi))
                noise = rng.normal(0, 8.0, len(t_chunk))
                chunk_data[ch_idx] = alpha + theta + noise
            
            # Simulated spike burst at minute 30
            if 1800 <= t_chunk_start < 1840:
                sz_burst = 180.0 * np.sin(2 * np.pi * 3.0 * t_chunk)
                chunk_data[2] += sz_burst
                chunk_data[1] += sz_burst
                
            digital_data = np.clip(chunk_data * scale, -32768, 32767).astype(np.int16)
            digital_data = digital_data.reshape(num_channels, chunk_seconds, sfreq)
            digital_data = np.transpose(digital_data, (1, 0, 2))
            
            f.write(digital_data.tobytes())
            
    file_size_mb = out_p.stat().st_size / (1024 * 1024)
    print(f"DONE! File created: {out_p.resolve()} | Size: {file_size_mb:.2f} MB | Duration: {duration_seconds}s (90 min)")

if __name__ == "__main__":
    write_pure_edf(5400, r"e:\BS_INTERN\EpiCare\backend\scratch\long_session_5400s_90min.edf")
