import asyncio
from app.services.eeg_reader import read_eeg_file
from app.services.eeg_preprocessing import preprocess_eeg
from app.ml.inference import predict
from app.services.spatial_localization import compute_spatial_localization

async def main():
    raw = await read_eeg_file('scratch/long_session_5400s_90min.edf', '.edf')
    duration = raw.data.shape[1] / raw.sampling_rate
    prep = await preprocess_eeg(raw.data, raw.sampling_rate, raw.channel_labels, 'models/seizure_detector/versions/v1')
    inf = predict(prep.model_inputs)
    spat = compute_spatial_localization(prep.model_inputs, inf.window_probabilities, inf.threshold)
    
    print("========================================")
    print(f"File Duration: {duration:.0f}s ({duration/60:.0f} minutes / {duration/3600:.1f} hours)")
    print(f"Total AI 10s Windows: {inf.total_windows} windows")
    print(f"Seizure Positive Windows: {inf.positive_windows} windows")
    print(f"Clinical Diagnosis: {inf.predicted_class}")
    print(f"Model Confidence: {inf.confidence * 100:.1f}%")
    print(f"Lobe Breakdown: {spat.get('lobe_breakdown')}")
    print(f"Neurologist Focal Summary: {spat.get('focal_localization')}")
    print("========================================")

if __name__ == "__main__":
    asyncio.run(main())
