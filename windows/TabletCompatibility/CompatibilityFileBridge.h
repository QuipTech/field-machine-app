#pragma once
#include <WebView2.h>
#include <wrl/client.h>
#include <string>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Data.Json.h>

namespace FieldMachine::Compatibility {
using winrt::Windows::Data::Json::IJsonValue;
using winrt::Windows::Data::Json::JsonObject;
using winrt::Windows::Data::Json::JsonValue;

std::wstring MachineDataFolder();
HRESULT RegisterFileBridge(ICoreWebView2 *view, HWND window);
HRESULT RegisterInputSafety(ICoreWebView2 *view);
void RegisterPowerEvents(ICoreWebView2 *view, HWND window);
void AcknowledgePowerEvent() noexcept;
void StopRemoteInput() noexcept;
winrt::Windows::Foundation::IAsyncOperation<IJsonValue> RunInputOperation(JsonObject message);
winrt::Windows::Foundation::IAsyncOperation<IJsonValue> RunDesignOperation(JsonObject message);
winrt::Windows::Foundation::IAsyncOperation<IJsonValue> RunAccessOperation(JsonObject message);
winrt::Windows::Foundation::IAsyncOperation<IJsonValue> RunGnssOperation(JsonObject message);
winrt::Windows::Foundation::IAsyncOperation<IJsonValue> RunPortalFileOperation(
    JsonObject message, Microsoft::WRL::ComPtr<ICoreWebView2> view, HWND window);
}
