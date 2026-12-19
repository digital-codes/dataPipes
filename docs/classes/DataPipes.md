[**datapipes v0.4.0**](../README.md)

***

[datapipes](../globals.md) / DataPipes

# Class: DataPipes

Defined in: [DataPipes.ts:64](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L64)

## Constructors

### Constructor

> **new DataPipes**(`container`, `width`, `height`, `callBack?`, `options?`): `DataPipes`

Defined in: [DataPipes.ts:135](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L135)

#### Parameters

##### container

`HTMLElement`

##### width

`number`

##### height

`number`

##### callBack?

`string` \| ((`result`) => `void`) \| `null`

##### options?

[`DataPipesOptions`](../interfaces/DataPipesOptions.md) = `{}`

#### Returns

`DataPipes`

## Methods

### addEdge()

> **addEdge**(`config`): `string` \| `null`

Defined in: [DataPipes.ts:262](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L262)

#### Parameters

##### config

[`EdgeConfig`](../interfaces/EdgeConfig.md)

#### Returns

`string` \| `null`

***

### addNode()

> **addNode**(`config`): `string`

Defined in: [DataPipes.ts:246](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L246)

#### Parameters

##### config

[`NodeConfig`](../interfaces/NodeConfig.md)

#### Returns

`string`

***

### cancelEdge()

> **cancelEdge**(): `void`

Defined in: [DataPipes.ts:383](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L383)

#### Returns

`void`

***

### canConnect()

> **canConnect**(`fromId`, `toId`, `toPort?`): [`ConnectCheck`](../type-aliases/ConnectCheck.md)

Defined in: [DataPipes.ts:287](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L287)

#### Parameters

##### fromId

`string`

##### toId

`string`

##### toPort?

`string`

#### Returns

[`ConnectCheck`](../type-aliases/ConnectCheck.md)

***

### center()

> **center**(): `void`

Defined in: [DataPipes.ts:446](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L446)

#### Returns

`void`

***

### fitToContent()

> **fitToContent**(`padding?`): `void`

Defined in: [DataPipes.ts:456](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L456)

#### Parameters

##### padding?

`number` = `40`

#### Returns

`void`

***

### freeInputs()

> **freeInputs**(`nodeId`): `string`[]

Defined in: [DataPipes.ts:304](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L304)

#### Parameters

##### nodeId

`string`

#### Returns

`string`[]

***

### fromJSON()

> **fromJSON**(`json`): `void`

Defined in: [DataPipes.ts:558](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L558)

#### Parameters

##### json

[`GraphJSON`](../interfaces/GraphJSON.md)

#### Returns

`void`

***

### getCanvas()

> **getCanvas**(): `HTMLCanvasElement`

Defined in: [DataPipes.ts:185](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L185)

#### Returns

`HTMLCanvasElement`

***

### getEdges()

> **getEdges**(): [`EdgeConfig`](../interfaces/EdgeConfig.md)[]

Defined in: [DataPipes.ts:354](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L354)

#### Returns

[`EdgeConfig`](../interfaces/EdgeConfig.md)[]

***

### getIconCacheSize()

> **getIconCacheSize**(): `number`

Defined in: [DataPipes.ts:597](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L597)

#### Returns

`number`

***

### getLastPngSize()

> **getLastPngSize**(): \{ `h`: `number`; `w`: `number`; \} \| `null`

Defined in: [DataPipes.ts:607](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L607)

#### Returns

\{ `h`: `number`; `w`: `number`; \} \| `null`

***

### getNodes()

> **getNodes**(): [`NodeConfig`](../interfaces/NodeConfig.md)[]

Defined in: [DataPipes.ts:351](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L351)

#### Returns

[`NodeConfig`](../interfaces/NodeConfig.md)[]

***

### getRenderCount()

> **getRenderCount**(): `number`

Defined in: [DataPipes.ts:602](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L602)

#### Returns

`number`

***

### getView()

> **getView**(): `object`

Defined in: [DataPipes.ts:418](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L418)

#### Returns

`object`

##### scale

> **scale**: `number`

##### translateX

> **translateX**: `number`

##### translateY

> **translateY**: `number`

***

### getViewRect()

> **getViewRect**(): `object`

Defined in: [DataPipes.ts:423](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L423)

#### Returns

`object`

##### h

> **h**: `number`

##### w

> **w**: `number`

##### x1

> **x1**: `number`

##### y1

> **y1**: `number`

***

### getWrapper()

> **getWrapper**(): `HTMLElement`

Defined in: [DataPipes.ts:181](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L181)

#### Returns

`HTMLElement`

***

### getZoom()

> **getZoom**(): `number`

Defined in: [DataPipes.ts:413](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L413)

#### Returns

`number`

***

### modifyEdgeStyle()

> **modifyEdgeStyle**(`id`, `newStyles`): `void`

Defined in: [DataPipes.ts:366](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L366)

#### Parameters

##### id

`string`

##### newStyles

`Partial`\<[`EdgeConfig`](../interfaces/EdgeConfig.md)\>

#### Returns

`void`

***

### modifyNodeStyle()

> **modifyNodeStyle**(`id`, `newStyles`): `void`

Defined in: [DataPipes.ts:358](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L358)

#### Parameters

##### id

`string`

##### newStyles

`Partial`\<[`NodeConfig`](../interfaces/NodeConfig.md)\>

#### Returns

`void`

***

### pan()

> **pan**(`dx`, `dy`): `void`

Defined in: [DataPipes.ts:433](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L433)

#### Parameters

##### dx

`number`

##### dy

`number`

#### Returns

`void`

***

### png()

> **png**(`options?`): `string`

Defined in: [DataPipes.ts:482](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L482)

#### Parameters

##### options?

###### bg?

`string`

###### maxWidth?

`number`

#### Returns

`string`

***

### removeEdge()

> **removeEdge**(`fromOrEdge`, `to?`, `known?`): `void`

Defined in: [DataPipes.ts:326](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L326)

#### Parameters

##### fromOrEdge

`string` \| [`EdgeConfig`](../interfaces/EdgeConfig.md)

##### to?

`string`

##### known?

[`EdgeConfig`](../interfaces/EdgeConfig.md)

#### Returns

`void`

***

### removeEdgeById()

> **removeEdgeById**(`id`): `void`

Defined in: [DataPipes.ts:347](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L347)

#### Parameters

##### id

`string`

#### Returns

`void`

***

### removeNode()

> **removeNode**(`id`): `void`

Defined in: [DataPipes.ts:312](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L312)

#### Parameters

##### id

`string`

#### Returns

`void`

***

### resetView()

> **resetView**(): `void`

Defined in: [DataPipes.ts:439](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L439)

#### Returns

`void`

***

### startEdge()

> **startEdge**(`nodeId`): `void`

Defined in: [DataPipes.ts:375](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L375)

#### Parameters

##### nodeId

`string`

#### Returns

`void`

***

### toJSON()

> **toJSON**(): [`GraphJSON`](../interfaces/GraphJSON.md)

Defined in: [DataPipes.ts:521](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L521)

#### Returns

[`GraphJSON`](../interfaces/GraphJSON.md)

***

### zoomin()

> **zoomin**(): `void`

Defined in: [DataPipes.ts:393](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L393)

#### Returns

`void`

***

### zoomLimits()

> **zoomLimits**(`min`, `max`): `void`

Defined in: [DataPipes.ts:406](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L406)

#### Parameters

##### min

`number`

##### max

`number`

#### Returns

`void`

***

### zoomout()

> **zoomout**(): `void`

Defined in: [DataPipes.ts:399](https://github.com/digital-codes/dataPipes/blob/faebccdb9cfebbfde29c08513337ea3909912e82/src/DataPipes.ts#L399)

#### Returns

`void`
