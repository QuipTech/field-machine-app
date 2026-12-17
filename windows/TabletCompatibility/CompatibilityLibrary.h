#pragma once
#include "CompatibilityFileBridge.h"

namespace FieldMachine::Compatibility {
// Operator-visible copies of transferred files:
// Documents\FIELD Machine\<machine>\Received and \Sent.
winrt::Windows::Foundation::IAsyncOperation<IJsonValue> RunLibraryOperation(JsonObject message);
}
