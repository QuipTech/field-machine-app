#include <Windows.h>
#include <cwctype>
#include <fstream>
#include <string>
#include "CompatibilityFileBridge.h"

// Reads NMEA output from the machine's GNSS receiver (or, in test mode, from
// gnss-mock.nmea). Files live only in %ProgramData%\FIELD Machine; callers
// never pass a path. A COM port can be opened by one program at a time, so a
// port held by GradeMetrix is reported as "busy" instead of being forced.
namespace FieldMachine::Compatibility {
namespace {
using winrt::Windows::Data::Json::JsonArray;

constexpr size_t MaxSettings = 16 * 1024;
constexpr size_t MaxMockFile = 256 * 1024;
constexpr size_t MaxPortText = 60 * 1024;
constexpr size_t MaxSentLine = 8 * 1024;
constexpr std::streamoff MaxSentLog = 2 * 1024 * 1024;
constexpr DWORD BaudRates[] = {4800, 9600, 19200, 38400, 57600, 115200};

JsonValue ReadText(std::wstring const &name, size_t maxSize) {
    std::ifstream file(MachineDataFolder() + L"\\" + name, std::ios::binary);
    if (!file) return JsonValue::CreateNullValue();
    std::string text(maxSize + 1, '\0');
    file.read(text.data(), static_cast<std::streamsize>(text.size()));
    const auto count = static_cast<size_t>(file.gcount());
    if (count > maxSize) throw winrt::hresult_invalid_argument();
    text.resize(count);
    // Notepad may save a UTF-8 byte order mark; JSON.parse rejects it.
    if (text.rfind("\xEF\xBB\xBF", 0) == 0) text.erase(0, 3);
    return JsonValue::CreateStringValue(winrt::to_hstring(text));
}

bool IsPortName(std::wstring const &port) {
    if (port.size() < 4 || port.size() > 6 || port.rfind(L"COM", 0) != 0) return false;
    for (size_t index = 3; index < port.size(); ++index) {
        if (!std::iswdigit(port[index])) return false;
    }
    return true;
}

IJsonValue ListPorts() {
    JsonArray ports;
    HKEY key = nullptr;
    // The key is missing when the tablet has no serial ports at all.
    if (RegOpenKeyExW(HKEY_LOCAL_MACHINE, L"HARDWARE\\DEVICEMAP\\SERIALCOMM", 0, KEY_READ, &key) != ERROR_SUCCESS) {
        return ports;
    }
    for (DWORD index = 0; index < 64; ++index) {
        wchar_t name[256];
        wchar_t data[32];
        DWORD nameSize = 256;
        DWORD dataSize = sizeof(data);
        DWORD type = 0;
        const auto status = RegEnumValueW(key, index, name, &nameSize, nullptr, &type,
            reinterpret_cast<BYTE *>(data), &dataSize);
        if (status == ERROR_NO_MORE_ITEMS) break;
        if (status != ERROR_SUCCESS || type != REG_SZ) continue;
        const size_t length = dataSize / sizeof(wchar_t);
        data[length < 31 ? length : 31] = L'\0';
        const std::wstring port(data);
        if (IsPortName(port)) ports.Append(JsonValue::CreateStringValue(port));
    }
    RegCloseKey(key);
    return ports;
}

JsonObject PortResult(const wchar_t *status, std::string const &text) {
    JsonObject result;
    result.SetNamedValue(L"status", JsonValue::CreateStringValue(status));
    result.SetNamedValue(L"text", JsonValue::CreateStringValue(winrt::to_hstring(text)));
    return result;
}

bool HasCompleteGga(std::string const &text) {
    const auto start = text.find("GGA,");
    return start != std::string::npos && text.find('\n', start) != std::string::npos;
}

bool ConfigurePort(HANDLE port, DWORD baudRate) {
    DCB settings{};
    settings.DCBlength = sizeof(settings);
    if (!GetCommState(port, &settings)) return false;
    // NMEA 0183: 8 data bits, no parity, one stop bit, no flow control.
    settings.BaudRate = baudRate;
    settings.ByteSize = 8;
    settings.Parity = NOPARITY;
    settings.StopBits = ONESTOPBIT;
    settings.fBinary = TRUE;
    settings.fParity = FALSE;
    settings.fOutxCtsFlow = FALSE;
    settings.fOutxDsrFlow = FALSE;
    settings.fOutX = FALSE;
    settings.fInX = FALSE;
    settings.fDtrControl = DTR_CONTROL_ENABLE;
    settings.fRtsControl = RTS_CONTROL_ENABLE;
    COMMTIMEOUTS timeouts{};
    timeouts.ReadIntervalTimeout = 50;
    timeouts.ReadTotalTimeoutConstant = 200;
    return SetCommState(port, &settings) && SetCommTimeouts(port, &timeouts) &&
        PurgeComm(port, PURGE_RXCLEAR);
}

// Opens the port read-only and collects text until one full GGA line arrives
// or the timeout passes. Nothing is ever written to the receiver.
JsonObject ReadPort(std::wstring const &name, DWORD baudRate, DWORD timeoutMs) {
    const std::wstring path = L"\\\\.\\" + name;
    HANDLE raw = CreateFileW(path.c_str(), GENERIC_READ, 0, nullptr, OPEN_EXISTING, 0, nullptr);
    if (raw == INVALID_HANDLE_VALUE) {
        const DWORD error = GetLastError();
        if (error == ERROR_ACCESS_DENIED || error == ERROR_SHARING_VIOLATION) return PortResult(L"busy", "");
        if (error == ERROR_FILE_NOT_FOUND || error == ERROR_PATH_NOT_FOUND) return PortResult(L"missing", "");
        return PortResult(L"error", "");
    }
    winrt::handle port(raw);
    if (!ConfigurePort(port.get(), baudRate)) return PortResult(L"error", "");
    std::string text;
    const ULONGLONG deadline = GetTickCount64() + timeoutMs;
    char buffer[512];
    while (GetTickCount64() < deadline && text.size() < MaxPortText && !HasCompleteGga(text)) {
        DWORD count = 0;
        if (!ReadFile(port.get(), buffer, sizeof(buffer), &count, nullptr)) return PortResult(L"error", text);
        text.append(buffer, count);
    }
    return PortResult(L"ok", text);
}

void RecordMockSend(std::string const &line) {
    if (line.empty() || line.size() > MaxSentLine || line.find_first_of("\r\n") != std::string::npos) {
        throw winrt::hresult_invalid_argument();
    }
    const auto path = MachineDataFolder() + L"\\gnss-mock-sent.jsonl";
    {
        std::ifstream existing(path, std::ios::binary | std::ios::ate);
        // Keep the test log small: start again once it passes the limit.
        if (existing && existing.tellg() > MaxSentLog) {
            existing.close();
            DeleteFileW(path.c_str());
        }
    }
    std::ofstream file(path, std::ios::binary | std::ios::app);
    file << line << '\n';
    if (!file) throw winrt::hresult_error(E_FAIL);
}

DWORD BaudRate(JsonObject const &message) {
    const auto value = static_cast<DWORD>(message.GetNamedNumber(L"baudRate"));
    for (const auto allowed : BaudRates) {
        if (value == allowed) return value;
    }
    throw winrt::hresult_invalid_argument();
}
}

winrt::Windows::Foundation::IAsyncOperation<IJsonValue> RunGnssOperation(JsonObject message) {
    const auto operation = message.GetNamedString(L"operation");
    co_await winrt::resume_background();
    if (operation == L"readSettings") co_return ReadText(L"gnss-settings.json", MaxSettings);
    if (operation == L"readMockFile") co_return ReadText(L"gnss-mock.nmea", MaxMockFile);
    if (operation == L"listPorts") co_return ListPorts();
    if (operation == L"readPort") {
        const std::wstring port(message.GetNamedString(L"port"));
        if (!IsPortName(port)) throw winrt::hresult_invalid_argument();
        const auto timeout = message.GetNamedNumber(L"timeoutMs");
        if (!(timeout >= 500 && timeout <= 10000)) throw winrt::hresult_invalid_argument();
        co_return ReadPort(port, BaudRate(message), static_cast<DWORD>(timeout));
    }
    if (operation != L"recordMockSend") throw winrt::hresult_invalid_argument();
    RecordMockSend(winrt::to_string(message.GetNamedString(L"line")));
    co_return JsonValue::CreateNullValue();
}
}
